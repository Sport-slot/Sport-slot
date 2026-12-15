import { Router } from 'express'
import { AppError, invalidDtoIn, notAuthorized, unsupportedKeys } from '@sportslot/api-format'
import { playerIdFromGateway, UUID_PATTERN } from '../gatewayAuth.js'

const ALLOWED_KEYS = ['reservationId', 'rating', 'comment']
const MAX_COMMENT_LENGTH = 2000

function toDtoOut(review) {
	return {
		id: review.id,
		reservationId: review.reservationId,
		venueId: review.venueId,
		playerId: review.playerId,
		rating: review.rating,
		comment: review.comment,
		createdAt: review.createdAt.toISOString(),
	}
}

function validateDtoIn({ reservationId, rating, comment }) {
	const missingKeyMap = {}
	const invalidTypeKeyMap = {}
	const invalidValueKeyMap = {}

	if (reservationId === undefined) {
		missingKeyMap.reservationId = 'reservationId je povinné.'
	} else if (typeof reservationId !== 'string') {
		invalidTypeKeyMap.reservationId = 'reservationId musí být řetězec.'
	} else if (!UUID_PATTERN.test(reservationId)) {
		invalidValueKeyMap.reservationId = 'reservationId musí být platné UUID.'
	}

	if (rating === undefined) {
		missingKeyMap.rating = 'rating je povinný.'
	} else if (typeof rating !== 'number') {
		invalidTypeKeyMap.rating = 'rating musí být číslo.'
	} else if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
		invalidValueKeyMap.rating = 'rating musí být celé číslo od 1 do 5.'
	}

	if (comment !== undefined && comment !== null) {
		if (typeof comment !== 'string') {
			invalidTypeKeyMap.comment = 'comment musí být řetězec.'
		} else if (comment.trim().length > MAX_COMMENT_LENGTH) {
			invalidValueKeyMap.comment = `comment může mít nejvýše ${MAX_COMMENT_LENGTH} znaků.`
		}
	}

	if ([missingKeyMap, invalidTypeKeyMap, invalidValueKeyMap].some((map) => Object.keys(map).length)) {
		throw invalidDtoIn({ missingKeyMap, invalidTypeKeyMap, invalidValueKeyMap })
	}
}

export function createReviewCreateRouter({ db, gatewaySecret = process.env.GATEWAY_SECRET, now = () => new Date() }) {
	const router = Router()

	router.post('/create', async (req, res) => {
		const playerId = playerIdFromGateway(req, gatewaySecret)
		const dtoIn = req.body

		if (!dtoIn || typeof dtoIn !== 'object' || Array.isArray(dtoIn)) {
			throw invalidDtoIn({ invalidTypeKeyMap: { dtoIn: 'Tělo požadavku musí být JSON objekt.' } })
		}

		validateDtoIn(dtoIn)

		const reservation = await db.reservation.findUnique({
			where: { id: dtoIn.reservationId },
			select: { id: true, venueId: true, playerId: true, endAt: true, status: true },
		})

		if (!reservation) {
			throw new AppError('reservationDoesNotExist', 'Rezervace nenalezena.', 404, { reservationId: dtoIn.reservationId })
		}

		if (reservation.playerId !== playerId) {
			throw notAuthorized()
		}

		if (reservation.status !== 'ACTIVE') {
			throw new AppError('reservationNotActive', 'Zrušenou rezervaci nelze hodnotit.', 409, { status: reservation.status })
		}

		// Stav "odehraná" neexistuje: je to aktivní rezervace, která už skončila (viz reservation/listMy).
		if (reservation.endAt > now()) {
			throw new AppError('reservationNotFinished', 'Hodnotit lze až po skončení rezervace.', 400, {
				endAt: reservation.endAt.toISOString(),
			})
		}

		let review
		try {
			review = await db.$transaction(async (tx) => {
				const created = await tx.review.create({
					data: {
						reservationId: reservation.id,
						venueId: reservation.venueId,
						playerId,
						rating: dtoIn.rating,
						comment: dtoIn.comment?.trim() || null,
					},
				})
				await tx.auditLog.create({
					data: {
						userId: playerId,
						action: 'review/create',
						entityType: 'Review',
						entityId: created.id,
						details: { reservationId: reservation.id, venueId: reservation.venueId, rating: created.rating },
					},
				})
				return created
			})
		} catch (error) {
			// Jedno hodnocení na rezervaci hlídá unikátní index, takže obstojí i souběžné požadavky.
			if (error.code === 'P2002') {
				throw new AppError('reviewAlreadyExists', 'Tuto rezervaci už jste ohodnotil(a).', 409, {
					reservationId: reservation.id,
				})
			}
			throw error
		}

		res.json({ ...toDtoOut(review), uuAppErrorMap: unsupportedKeys(req, dtoIn, ALLOWED_KEYS) })
	})

	return router
}
