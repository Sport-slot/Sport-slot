import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'

const VENUE_ID = '00000000-0000-4000-8000-000000000101'
const MISSING_ID = '00000000-0000-4000-8000-000000000999'
const REVIEW_1 = '00000000-0000-4000-8000-000000000501'
const REVIEW_2 = '00000000-0000-4000-8000-000000000502'

function review(id, rating, comment, createdAt) {
	return {
		id,
		reservationId: '00000000-0000-4000-8000-000000000301',
		venueId: VENUE_ID,
		playerId: '00000000-0000-4000-8000-000000000007',
		rating,
		comment,
		createdAt: new Date(createdAt),
	}
}

function fakeDb({ reviews = [], total = reviews.length, average = null } = {}) {
	const calls = { findMany: [], count: [], aggregate: [] }
	return {
		calls,
		venue: { findUnique: async ({ where }) => (where.id === VENUE_ID ? { id: VENUE_ID } : null) },
		review: {
			findMany: async (args) => {
				calls.findMany.push(args)
				return reviews
			},
			count: async (args) => {
				calls.count.push(args)
				return total
			},
			aggregate: async (args) => {
				calls.aggregate.push(args)
				return { _avg: { rating: average } }
			},
		},
	}
}

function list(db, query) {
	return request(createApp({ db })).get('/review/listByVenue').query(query)
}

test('GET /review/listByVenue returns the reviews of the venue without player and reservation', async () => {
	const db = fakeDb({
		reviews: [
			review(REVIEW_2, 5, 'Skvělý povrch.', '2026-12-12T18:30:00Z'),
			review(REVIEW_1, 3, null, '2026-12-11T10:00:00Z'),
		],
	})

	const response = await list(db, { venueId: VENUE_ID })

	assert.equal(response.status, 200)
	assert.deepEqual(response.body, {
		itemList: [
			{ id: REVIEW_2, venueId: VENUE_ID, rating: 5, comment: 'Skvělý povrch.', createdAt: '2026-12-12T18:30:00.000Z' },
			{ id: REVIEW_1, venueId: VENUE_ID, rating: 3, comment: null, createdAt: '2026-12-11T10:00:00.000Z' },
		],
		pageInfo: { pageIndex: 0, pageSize: 20, total: 2 },
		averageRating: null,
		uuAppErrorMap: {},
	})
	assert.deepEqual(db.calls.findMany[0], {
		where: { venueId: VENUE_ID },
		orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
		skip: 0,
		take: 20,
	})
	assert.deepEqual(db.calls.count[0], { where: { venueId: VENUE_ID } })
})

test('GET /review/listByVenue returns the average rating of all reviews rounded to one decimal', async () => {
	const db = fakeDb({ reviews: [review(REVIEW_1, 4, null, '2026-12-11T10:00:00Z')], total: 3, average: 4.333333 })

	const response = await list(db, { venueId: VENUE_ID })

	assert.equal(response.status, 200)
	assert.equal(response.body.averageRating, 4.3)
	assert.deepEqual(db.calls.aggregate[0], { where: { venueId: VENUE_ID }, _avg: { rating: true } })
})

test('GET /review/listByVenue pages the reviews and keeps the total', async () => {
	const db = fakeDb({ reviews: [], total: 7 })

	const response = await list(db, { venueId: VENUE_ID, pageIndex: '2', pageSize: '5' })

	assert.equal(response.status, 200)
	assert.deepEqual(response.body.itemList, [])
	assert.deepEqual(response.body.pageInfo, { pageIndex: 2, pageSize: 5, total: 7 })
	assert.equal(db.calls.findMany[0].skip, 10)
	assert.equal(db.calls.findMany[0].take, 5)
})

test('GET /review/listByVenue returns an empty list for a venue without reviews', async () => {
	const response = await list(fakeDb(), { venueId: VENUE_ID })

	assert.equal(response.status, 200)
	assert.deepEqual(response.body.itemList, [])
	assert.equal(response.body.pageInfo.total, 0)
})

test('GET /review/listByVenue returns 404 for an unknown venue', async () => {
	const db = fakeDb()

	const response = await list(db, { venueId: MISSING_ID })

	assert.equal(response.status, 404)
	assert.deepEqual(response.body.uuAppErrorMap['review/listByVenue/venueDoesNotExist'].paramMap, { venueId: MISSING_ID })
	assert.equal(db.calls.findMany.length, 0)
})

test('GET /review/listByVenue warns about unsupported keys', async () => {
	const response = await list(fakeDb(), { venueId: VENUE_ID, sort: 'rating' })

	assert.equal(response.status, 200)
	assert.deepEqual(response.body.uuAppErrorMap['review/listByVenue/unsupportedKeys'].paramMap.unsupportedKeyList, ['sort'])
})

test('GET /review/listByVenue validates dtoIn', async () => {
	const cases = [
		[{}, 'missingKeyMap', ['venueId']],
		['venueId=a&venueId=b&pageSize=1&pageSize=2', 'invalidTypeKeyMap', ['venueId', 'pageSize']],
		[{ venueId: 'abc', pageIndex: '-1', pageSize: '0' }, 'invalidValueKeyMap', ['venueId', 'pageIndex', 'pageSize']],
		[{ venueId: VENUE_ID, pageSize: '101' }, 'invalidValueKeyMap', ['pageSize']],
		[{ venueId: VENUE_ID, pageIndex: '1.5' }, 'invalidValueKeyMap', ['pageIndex']],
	]
	for (const [query, map, keys] of cases) {
		const response = await list(fakeDb(), query)
		assert.equal(response.status, 400)
		assert.deepEqual(Object.keys(response.body.uuAppErrorMap['review/listByVenue/invalidDtoIn'].paramMap[map]), keys)
	}
})

test('GET /review/listByVenue does not need a login', async () => {
	const response = await list(fakeDb(), { venueId: VENUE_ID })

	assert.equal(response.status, 200)
})
