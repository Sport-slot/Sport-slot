import { Router } from "express";
import {
  AppError,
  invalidDtoIn,
  unsupportedKeys,
  notAuthenticated,
  notAuthorized,
} from "@sportslot/api-format";
import { managerIdFromGateway } from "../gatewayAuth.js";

const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

const MAX_PAGE_SIZE = 100;

function parsePageNumber(
  value,
  defaultValue,
  minimum,
  maximum = Number.MAX_SAFE_INTEGER,
) {
  if (value === undefined) return defaultValue;

  if (typeof value !== "string" || !/^\d+$/.test(value)) {
    return null;
  }

  const number = Number(value);

  if (!Number.isSafeInteger(number) || number < minimum || number > maximum) {
    return null;
  }

  return number;
}

function checkCourtFields(dtoIn, invalidTypeKeyMap, invalidValueKeyMap) {
  for (const [key, maxLength] of [
    ["name", 50],
    ["sport", 50],
    ["surface", 100],
  ]) {
    const value = dtoIn[key];

    if (value === undefined) continue;

    if (typeof value !== "string") {
      invalidTypeKeyMap[key] = `${key} musí být řetězec.`;
    } else if (
      value.length < 1 ||
      value.length > maxLength ||
      !/\S/.test(value)
    ) {
      invalidValueKeyMap[key] =
        `${key} musí obsahovat 1 až ${maxLength} znaků a nesmí být prázdný.`;
    }
  }

  if (dtoIn.indoor !== undefined && typeof dtoIn.indoor !== "boolean") {
    invalidTypeKeyMap.indoor = "indoor musí být boolean.";
  }
}

function requireJsonObject(dtoIn) {
  if (!dtoIn || typeof dtoIn !== "object" || Array.isArray(dtoIn)) {
    throw invalidDtoIn({
      invalidTypeKeyMap: {
        dtoIn: "Tělo požadavku musí být JSON objekt.",
      },
    });
  }
}

export function createCourtRouter({
  db,
  gatewaySecret = process.env.GATEWAY_SECRET,
}) {
  const router = Router();

  router.get("/list", async (req, res) => {
    const { venueId } = req.query;

    const missingKeyMap = {};
    const invalidTypeKeyMap = {};
    const invalidValueKeyMap = {};

    if (venueId === undefined) {
      missingKeyMap.venueId = "venueId je povinný.";
    } else if (typeof venueId !== "string") {
      invalidTypeKeyMap.venueId = "venueId musí být řetězec.";
    } else if (!UUID_PATTERN.test(venueId)) {
      invalidValueKeyMap.venueId = "venueId musí být platné UUID.";
    }

    const pageIndex = parsePageNumber(req.query.pageIndex, 0, 0);
    const pageSize = parsePageNumber(req.query.pageSize, 20, 1, MAX_PAGE_SIZE);

    if (pageIndex === null) {
      invalidValueKeyMap.pageIndex = "pageIndex musí být celé číslo od 0.";
    }

    if (pageSize === null) {
      invalidValueKeyMap.pageSize = `pageSize musí být celé číslo od 1 do ${MAX_PAGE_SIZE}.`;
    }

    if (
      Object.keys(missingKeyMap).length ||
      Object.keys(invalidTypeKeyMap).length ||
      Object.keys(invalidValueKeyMap).length
    ) {
      throw invalidDtoIn({
        missingKeyMap,
        invalidTypeKeyMap,
        invalidValueKeyMap,
      });
    }

    const skip = pageIndex * pageSize;

    if (!Number.isSafeInteger(skip)) {
      throw invalidDtoIn({
        invalidValueKeyMap: {
          pageIndex: "Požadovaná stránka je příliš vysoká.",
        },
      });
    }

    const venue = await db.venue.findUnique({
      where: { id: venueId },
      select: { id: true },
    });

    if (!venue) {
      throw new AppError("venueDoesNotExist", "Sportoviště nenalezeno.", 404, {
        venueId,
      });
    }

    const where = { venueId };

    const [total, itemList] = await Promise.all([
      db.court.count({ where }),
      db.court.findMany({
        where,
        orderBy: [{ name: "asc" }, { id: "asc" }],
        skip,
        take: pageSize,
        select: {
          id: true,
          venueId: true,
          name: true,
          sport: true,
          surface: true,
          indoor: true,
        },
      }),
    ]);

    res.json({
      itemList,
      pageInfo: {
        pageIndex,
        pageSize,
        total,
      },
      uuAppErrorMap: unsupportedKeys(req, req.query, [
        "venueId",
        "pageIndex",
        "pageSize",
      ]),
    });
  });


router.post("/create", async (req, res) => {
  // 1. Only the trusted gateway may forward authenticated requests.
  if (typeof gatewaySecret !== "string" || gatewaySecret.length < 32) {
    throw new AppError(
      "gatewayUnavailable",
      "Ověření gateway není nakonfigurováno.",
      503,
    );
  }

  

  if (req.get("x-gateway-secret") !== gatewaySecret) {
    throw notAuthenticated();
  }

  const userId = req.get("x-user-id");
  const roles = (req.get("x-user-roles") ?? "").split(",");

  if (!userId || !UUID_PATTERN.test(userId)) {
    throw notAuthenticated();
  }

  if (!roles.includes("PLAYER") || !roles.includes("MANAGER")) {
    throw notAuthorized();
  }

  // 2. Validate the request body.
  const dtoIn = req.body;

  requireJsonObject(dtoIn);

  const requiredKeys = [
    "venueId",
    "name",
    "sport",
    "surface",
    "indoor",
  ];

  const missingKeyMap = {};
  const invalidTypeKeyMap = {};
  const invalidValueKeyMap = {};

  for (const key of requiredKeys) {
    if (!Object.hasOwn(dtoIn, key)) {
      missingKeyMap[key] = `${key} je povinný.`;
    }
  }

  const { venueId, name, sport, surface, indoor } = dtoIn;

  if (venueId !== undefined) {
    if (typeof venueId !== "string") {
      invalidTypeKeyMap.venueId = "venueId musí být řetězec.";
    } else if (!UUID_PATTERN.test(venueId)) {
      invalidValueKeyMap.venueId = "venueId musí být platné UUID.";
    }
  }

  checkCourtFields(dtoIn, invalidTypeKeyMap, invalidValueKeyMap);

  if (
    Object.keys(missingKeyMap).length ||
    Object.keys(invalidTypeKeyMap).length ||
    Object.keys(invalidValueKeyMap).length
  ) {
    throw invalidDtoIn({
      missingKeyMap,
      invalidTypeKeyMap,
      invalidValueKeyMap,
    });
  }

  // 3. Check that the venue exists and belongs to this manager.
  const venue = await db.venue.findUnique({
    where: { id: venueId },
    select: { id: true, managerId: true },
  });

  if (!venue) {
    throw new AppError(
      "venueDoesNotExist",
      "Sportoviště nenalezeno.",
      404,
      { venueId },
    );
  }

  if (venue.managerId !== userId) {
    throw notAuthorized();
  }

  // 4. Create the court. PostgreSQL enforces unique (venueId, name).
  let court;

  try {
    court = await db.$transaction(async (tx) => {
      const created = await tx.court.create({
        data: {
          venueId,
          name,
          sport,
          surface,
          indoor,
        },
        select: {
          id: true,
          venueId: true,
          name: true,
          sport: true,
          surface: true,
          indoor: true,
        },
      });
      await tx.auditLog.create({
        data: {
          userId,
          action: "court/create",
          entityType: "Court",
          entityId: created.id,
          details: { venueId, name, sport, surface, indoor },
        },
      });
      return created;
    });
  } catch (error) {
    if (error.code === "P2002") {
      throw new AppError(
        "courtAlreadyExists",
        "Kurt s tímto názvem už existuje.",
        409,
        { venueId, name },
      );
    }

    throw error;
  }

  // 5. Return the documented response format.
  res.status(200).json({
    ...court,
    uuAppErrorMap: unsupportedKeys(req, dtoIn, requiredKeys),
  });
});

router.post("/update", async (req, res) => {
  const managerId = managerIdFromGateway(req, gatewaySecret);
  const dtoIn = req.body;

  requireJsonObject(dtoIn);

  const missingKeyMap = {};
  const invalidTypeKeyMap = {};
  const invalidValueKeyMap = {};
  const { id, name, sport, surface, indoor } = dtoIn;

  if (id === undefined) {
    missingKeyMap.id = "id je povinný.";
  } else if (typeof id !== "string") {
    invalidTypeKeyMap.id = "id musí být řetězec.";
  } else if (!UUID_PATTERN.test(id)) {
    invalidValueKeyMap.id = "id musí být platné UUID.";
  }

  checkCourtFields(dtoIn, invalidTypeKeyMap, invalidValueKeyMap);

  if (
    Object.keys(missingKeyMap).length ||
    Object.keys(invalidTypeKeyMap).length ||
    Object.keys(invalidValueKeyMap).length
  ) {
    throw invalidDtoIn({
      missingKeyMap,
      invalidTypeKeyMap,
      invalidValueKeyMap,
    });
  }

  const court = await db.court.findUnique({
    where: {id},
    include: {
      venue: true,
    },
  });
  if (!court) {
    throw new AppError(
            "courtDoesNotExist",
            "Kurt nenalezen.",
            404,
            { id }

    );
  }
  if (court.venue.managerId !== managerId) {
    throw notAuthorized();
  }
  const data = {
    ...(name !== undefined && { name }),
    ...(sport !== undefined && { sport }),
    ...(surface !== undefined && { surface }),
    ...(indoor !== undefined && { indoor }),
  };

  let updated;

  try {
    updated = await db.$transaction(async (tx) => {
      const result = await tx.court.update({
        where: { id },
        data,
      });

      await tx.auditLog.create({
        data: {
          userId: managerId,
          action: "court/update",
          entityType: "Court",
          entityId: id,
          details: {
            before: {
              name: court.name,
              sport: court.sport,
              surface: court.surface,
              indoor: court.indoor,
            },
            after: data,
          },
        },

      });
      return result;
    });
  } catch (error) {
    if (error.code === "P2002") {
      throw new AppError(
        "courtAlreadyExists",
        "Kurt s tímto názvem už existuje.",
        409,
        { id, name },
      );
    }

    throw error;
  }

  res.json({
    ...updated,
    uuAppErrorMap: unsupportedKeys(req, dtoIn, [
      "id",
      "name",
      "sport",
      "surface",
      "indoor",
    ]),
  });


});

router.post("/delete", async (req, res) => {
  const managerId = managerIdFromGateway(req, gatewaySecret);
  const dtoIn = req.body;

  requireJsonObject(dtoIn);

  const { id } = dtoIn;
  if (!id) {
  throw invalidDtoIn({
    missingKeyMap: {
      id: "id je povinný."
    }
  });
}
if (typeof id !== "string" || !UUID_PATTERN.test(id)) {
  throw invalidDtoIn({
    invalidValueKeyMap: {
      id: "id musí být platné UUID."
    }
  });
}

const court = await db.court.findUnique({
  where: {id},
  include: {
    venue: {
      select: {
        managerId: true,
      },
    },
  },
});
if (!court) {
  throw new AppError(
    "courtDoesNotExist",
    "Kurt nenalezen.",
    404,
    { id },
  );
}

if (court.venue.managerId !== managerId ) {
  throw notAuthorized();
}

await db.$transaction(async (tx) => {
  const upcomingReservations = await tx.reservation.count({
    where: { courtId: id, status: "ACTIVE", endAt: { gt: new Date() } },
  });

  if (upcomingReservations > 0) {
    throw new AppError(
      "courtHasReservations",
      "Kurt má nadcházející rezervace, proto ho nelze odebrat.",
      409,
      { id, upcomingReservations },
    );
  }

  const deletedRules = await tx.priceRule.deleteMany({
    where: {
      courtId: id,
    },
  });
  await tx.court.delete({
    where: {
      id,
    },
  });

  	await tx.auditLog.create({
						data: {
							userId: managerId,
							action: 'court/delete',
							entityType: 'Court',
							entityId: id,
							details: { 
                name: court.name,
                sport: court.sport,
                venueId: court.venueId,
                deletedRules: deletedRules.count,
              },
						},
					});



});
  	
  res.json({
    id,
    deleted: true,
    uuAppErrorMap: unsupportedKeys(req, dtoIn, ["id"]),
  });
});


  return router;
}
