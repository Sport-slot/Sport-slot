import { Router } from 'express'
import { AppError, invalidDtoIn, unsupportedKeys } from '@sportslot/api-format'
import { UUID_PATTERN } from '../gatewayAuth.js'

const ALLOWED_KEYS = ['venueId', 'pageIndex', 'pageSize']
const DEFAULT_PAGE_SIZE = 20
const MAX_PAGE_SIZE = 100

// Veřejná odpověď schválně neobsahuje reservationId ani playerId.
function toDtoOut(review) {
	return {
		id: review.id,
		venueId: review.venueId,
		rating: review.rating,
		comment: review.comment,
		createdAt: review.createdAt.toISOString(),
	}
}

function readInteger(query, key, { min, max, fallback }, invalidTypeKeyMap, invalidValueKeyMap) {
	const value = query[key]

	if (value === undefined || value === '') return fallback

	if (typeof value !== 'string') {
		invalidTypeKeyMap[key] = `${key} musí být jedno číslo.`
		return fallback
	}

	const number = /^\d+$/.test(value) ? Number(value) : NaN

	if (!Number.isSafeInteger(number) || number < min || number > max) {
		invalidValueKeyMap[key] = `${key} musí být celé číslo od ${min} do ${max}.`
		return fallback
	}

	return number
}

export function createReviewListByVenueRouter({ db }) {
	const router = Router()

	router.get('/listByVenue', async (req, res) => {
		const { venueId } = req.query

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

		const pageIndex = readInteger(
			req.query,
			'pageIndex',
			{ min: 0, max: 1_000_000, fallback: 0 },
			invalidTypeKeyMap,
			invalidValueKeyMap,
		)
		const pageSize = readInteger(
			req.query,
			'pageSize',
			{ min: 1, max: MAX_PAGE_SIZE, fallback: DEFAULT_PAGE_SIZE },
			invalidTypeKeyMap,
			invalidValueKeyMap,
		)

		if (Object.keys(missingKeyMap).length || Object.keys(invalidTypeKeyMap).length || Object.keys(invalidValueKeyMap).length) {
			throw invalidDtoIn({ missingKeyMap, invalidTypeKeyMap, invalidValueKeyMap })
		}

		const venue = await db.venue.findUnique({ where: { id: venueId }, select: { id: true } })

		if (!venue) {
			throw new AppError('venueDoesNotExist', 'Sportoviště nenalezeno.', 404, { venueId })
		}

		const [reviews, total, aggregate] = await Promise.all([
			db.review.findMany({
				where: { venueId },
				orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
				skip: pageIndex * pageSize,
				take: pageSize,
			}),
			db.review.count({ where: { venueId } }),
			db.review.aggregate({ where: { venueId }, _avg: { rating: true } }),
		])
		const average = aggregate._avg.rating

		res.json({
			itemList: reviews.map(toDtoOut),
			pageInfo: { pageIndex, pageSize, total },
			averageRating: average === null ? null : Math.round(Number(average) * 10) / 10,
			uuAppErrorMap: unsupportedKeys(req, req.query, ALLOWED_KEYS),
		})
	})

	return router
}
