import { Router } from 'express'
import { AppError, invalidDtoIn, notAuthorized, unsupportedKeys } from '@sportslot/api-format'
import { managerIdFromGateway, UUID_PATTERN } from '../gatewayAuth.js'
import { nextDate, pragueDayStart, toPragueLocal } from '../pragueTime.js'

const ALLOWED_KEYS = ['venueId', 'date']
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

const reservationSelect = {
	id: true,
	courtId: true,
	playerId: true,
	playerName: true,
	startAt: true,
	endAt: true,
	totalPrice: true,
	status: true,
	cancelledAt: true,
}

function isRealDate(value) {
	const parsed = new Date(`${value}T00:00:00Z`)
	return !Number.isNaN(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value
}

function toReservationDto(reservation) {
	return {
		id: reservation.id,
		playerId: reservation.playerId,
		playerName: reservation.playerName,
		startAt: reservation.startAt.toISOString(),
		endAt: reservation.endAt.toISOString(),
		totalPrice: Number(reservation.totalPrice),
		status: reservation.status,
		cancelledAt: reservation.cancelledAt ? reservation.cancelledAt.toISOString() : null,
	}
}

export function createReservationListByVenueRouter({ db, gatewaySecret = process.env.GATEWAY_SECRET, now = () => new Date() }) {
	const router = Router()

	router.get('/listByVenue', async (req, res) => {
		const managerId = managerIdFromGateway(req, gatewaySecret)
		const { venueId, date } = req.query

		const missingKeyMap = {}
		const invalidTypeKeyMap = {}
		const invalidValueKeyMap = {}

		if (venueId === undefined) {
			missingKeyMap.venueId = 'venueId je povinný.'
		} else if (typeof venueId !== 'string') {
			invalidTypeKeyMap.venueId = 'venueId musí být řetězec.'
		} else if (!UUID_PATTERN.test(venueId)) {
			invalidValueKeyMap.venueId = 'venueId musí být platné UUID.'
		}

		if (date !== undefined) {
			if (typeof date !== 'string') {
				invalidTypeKeyMap.date = 'date musí být řetězec.'
			} else if (!DATE_PATTERN.test(date) || !isRealDate(date)) {
				invalidValueKeyMap.date = 'date musí být platné datum ve tvaru RRRR-MM-DD.'
			}
		}

		if (Object.keys(missingKeyMap).length || Object.keys(invalidTypeKeyMap).length || Object.keys(invalidValueKeyMap).length) {
			throw invalidDtoIn({ missingKeyMap, invalidTypeKeyMap, invalidValueKeyMap })
		}

		const venue = await db.venue.findUnique({
			where: { id: venueId },
			select: {
				id: true,
				name: true,
				managerId: true,
				courts: { orderBy: [{ name: 'asc' }, { id: 'asc' }], select: { id: true, name: true, sport: true } },
			},
		})

		if (!venue) {
			throw new AppError('venueDoesNotExist', 'Sportoviště nenalezeno.', 404, { venueId })
		}

		if (venue.managerId !== managerId) {
			throw notAuthorized()
		}

		const day = date ?? toPragueLocal(now()).date
		const dayStart = pragueDayStart(day)
		const dayEnd = pragueDayStart(nextDate(day))

		const reservations = venue.courts.length
			? await db.reservation.findMany({
					where: { venueId, startAt: { lt: dayEnd }, endAt: { gt: dayStart } },
					orderBy: [{ startAt: 'asc' }, { id: 'asc' }],
					select: reservationSelect,
				})
			: []

		const courtList = venue.courts.map((court) => ({
			id: court.id,
			name: court.name,
			sport: court.sport,
			reservationList: reservations.filter((reservation) => reservation.courtId === court.id).map(toReservationDto),
		}))

		res.json({
			venueId: venue.id,
			venueName: venue.name,
			date: day,
			courtList,
			uuAppErrorMap: unsupportedKeys(req, req.query, ALLOWED_KEYS),
		})
	})

	return router
}
