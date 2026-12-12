import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'

const GATEWAY_SECRET = 'test-gateway-secret-at-least-32-characters'
const PLAYER_ID = '00000000-0000-4000-8000-000000000007'
const OTHER_ID = '00000000-0000-4000-8000-000000000008'
const VENUE_ID = '00000000-0000-4000-8000-000000000101'
const RESERVATION_ID = '00000000-0000-4000-8000-000000000301'
const MISSING_ID = '00000000-0000-4000-8000-000000000999'
const REVIEW_ID = '00000000-0000-4000-8000-000000000501'
const NOW = new Date('2026-12-10T16:00:00Z')

function headers({ userId = PLAYER_ID, roles = 'PLAYER' } = {}) {
	return { 'x-gateway-secret': GATEWAY_SECRET, 'x-user-id': userId, 'x-user-roles': roles }
}

function fakeDb({ endAt = '2026-12-10T15:00:00Z', status = 'ACTIVE', failWith } = {}) {
	const calls = { reviews: [], auditLogs: [] }
	return {
		calls,
		reservation: {
			findUnique: async ({ where }) =>
				where.id === RESERVATION_ID
					? { id: RESERVATION_ID, venueId: VENUE_ID, playerId: PLAYER_ID, endAt: new Date(endAt), status }
					: null,
		},
		$transaction: async (callback) =>
			callback({
				review: {
					create: async ({ data }) => {
						if (failWith) throw failWith
						calls.reviews.push(data)
						return { id: REVIEW_ID, ...data, createdAt: NOW }
					},
				},
				auditLog: {
					create: async ({ data }) => {
						calls.auditLogs.push(data)
						return data
					},
				},
			}),
	}
}

function create(db, body, requestHeaders = headers()) {
	return request(createApp({ db, gatewaySecret: GATEWAY_SECRET, now: () => NOW }))
		.post('/review/create')
		.set(requestHeaders)
		.send(body)
}

test('POST /review/create stores the review for the venue of the reservation and logs it', async () => {
	const db = fakeDb()

	const response = await create(db, { reservationId: RESERVATION_ID, rating: 5, comment: '  Skvělý povrch.  ' })

	assert.equal(response.status, 200)
	assert.deepEqual(response.body, {
		id: REVIEW_ID,
		reservationId: RESERVATION_ID,
		venueId: VENUE_ID,
		playerId: PLAYER_ID,
		rating: 5,
		comment: 'Skvělý povrch.',
		createdAt: NOW.toISOString(),
		uuAppErrorMap: {},
	})
	assert.equal(db.calls.auditLogs.length, 1)
	assert.equal(db.calls.auditLogs[0].action, 'review/create')
	assert.equal(db.calls.auditLogs[0].entityId, REVIEW_ID)
})

test('POST /review/create stores a missing or blank comment as null', async () => {
	for (const comment of [undefined, null, '   ']) {
		const response = await create(fakeDb(), { reservationId: RESERVATION_ID, rating: 3, comment })
		assert.equal(response.status, 200)
		assert.equal(response.body.comment, null)
	}
})

test('POST /review/create ignores an author and venue sent by the client', async () => {
	const db = fakeDb()

	const response = await create(db, { reservationId: RESERVATION_ID, rating: 4, playerId: OTHER_ID, venueId: MISSING_ID })

	assert.equal(response.status, 200)
	assert.equal(db.calls.reviews[0].playerId, PLAYER_ID)
	assert.equal(db.calls.reviews[0].venueId, VENUE_ID)
	assert.deepEqual(response.body.uuAppErrorMap['review/create/unsupportedKeys'].paramMap.unsupportedKeyList, ['playerId', 'venueId'])
})

test('POST /review/create accepts a review from the moment the reservation ends', async () => {
	const atEnd = await create(fakeDb({ endAt: NOW.toISOString() }), { reservationId: RESERVATION_ID, rating: 4 })
	assert.equal(atEnd.status, 200)

	const db = fakeDb({ endAt: '2026-12-10T16:00:01Z' })
	const before = await create(db, { reservationId: RESERVATION_ID, rating: 4 })
	assert.equal(before.status, 400)
	assert.deepEqual(before.body.uuAppErrorMap['review/create/reservationNotFinished'].paramMap, { endAt: '2026-12-10T16:00:01.000Z' })
	assert.equal(db.calls.reviews.length, 0)
})

test('POST /review/create refuses a cancelled reservation', async () => {
	const response = await create(fakeDb({ status: 'CANCELLED' }), { reservationId: RESERVATION_ID, rating: 4 })

	assert.equal(response.status, 409)
	assert.ok(response.body.uuAppErrorMap['review/create/reservationNotActive'])
})

test('POST /review/create refuses a second review of the same reservation', async () => {
	const db = fakeDb({ failWith: Object.assign(new Error('unique'), { code: 'P2002' }) })

	const response = await create(db, { reservationId: RESERVATION_ID, rating: 4 })

	assert.equal(response.status, 409)
	assert.ok(response.body.uuAppErrorMap['review/create/reviewAlreadyExists'])
	assert.equal(db.calls.auditLogs.length, 0)
})

test('POST /review/create forbids someone else\'s reservation', async () => {
	const response = await create(fakeDb(), { reservationId: RESERVATION_ID, rating: 1 }, headers({ userId: OTHER_ID }))

	assert.equal(response.status, 403)
})

test('POST /review/create returns 404 for an unknown reservation', async () => {
	const response = await create(fakeDb(), { reservationId: MISSING_ID, rating: 4 })

	assert.equal(response.status, 404)
	assert.ok(response.body.uuAppErrorMap['review/create/reservationDoesNotExist'])
})

test('POST /review/create validates dtoIn', async () => {
	const cases = [
		[{}, 'missingKeyMap', ['reservationId', 'rating']],
		[{ reservationId: 1, rating: '5', comment: 7 }, 'invalidTypeKeyMap', ['reservationId', 'rating', 'comment']],
		[{ reservationId: 'abc', rating: 0, comment: 'a'.repeat(2001) }, 'invalidValueKeyMap', ['reservationId', 'rating', 'comment']],
		[{ reservationId: RESERVATION_ID, rating: 6 }, 'invalidValueKeyMap', ['rating']],
		[{ reservationId: RESERVATION_ID, rating: 4.5 }, 'invalidValueKeyMap', ['rating']],
		[[], 'invalidTypeKeyMap', ['dtoIn']],
	]
	for (const [body, map, keys] of cases) {
		const response = await create(fakeDb(), body)
		assert.equal(response.status, 400)
		assert.deepEqual(Object.keys(response.body.uuAppErrorMap['review/create/invalidDtoIn'].paramMap[map]), keys)
	}
})

test('POST /review/create requires the gateway identity and the PLAYER role', async () => {
	const body = { reservationId: RESERVATION_ID, rating: 4 }

	assert.equal((await create(fakeDb(), body, {})).status, 401)
	assert.equal((await create(fakeDb(), body, headers({ roles: 'MANAGER' }))).status, 403)
})
