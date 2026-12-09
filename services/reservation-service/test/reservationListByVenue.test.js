import assert from 'node:assert/strict'
import { test } from 'node:test'
import request from 'supertest'
import { createApp } from '../src/app.js'

const GATEWAY_SECRET = 'test-gateway-secret-at-least-32-characters'
const MANAGER_ID = '00000000-0000-4000-8000-000000000011'
const OTHER_ID = '00000000-0000-4000-8000-000000000012'
const VENUE_ID = '00000000-0000-4000-8000-000000000101'
const COURT_1 = '00000000-0000-4000-8000-000000000201'
const COURT_2 = '00000000-0000-4000-8000-000000000202'
const NOW = new Date('2026-12-10T10:00:00Z')

function headers(overrides = {}) {
	return { 'x-gateway-secret': GATEWAY_SECRET, 'x-user-id': MANAGER_ID, 'x-user-roles': 'PLAYER,MANAGER', ...overrides }
}

function reservation(id, courtId, startAt, status = 'ACTIVE') {
	return {
		id,
		courtId,
		playerId: '00000000-0000-4000-8000-000000000007',
		playerName: 'Jana Nováková',
		startAt: new Date(startAt),
		endAt: new Date(new Date(startAt).getTime() + 3600000),
		totalPrice: '200.00',
		status,
		cancelledAt: status === 'CANCELLED' ? new Date('2026-12-09T10:00:00Z') : null,
	}
}

function fakeDb({ venue = undefined, reservations = [] } = {}) {
	const calls = { findMany: [] }
	const defaultVenue = {
		id: VENUE_ID,
		name: 'Sportcentrum',
		managerId: MANAGER_ID,
		courts: [
			{ id: COURT_1, name: 'Hřiště 1', sport: 'fotbal' },
			{ id: COURT_2, name: 'Hřiště 2', sport: 'tenis' },
		],
	}
	return {
		calls,
		venue: { findUnique: async () => (venue === undefined ? defaultVenue : venue) },
		reservation: {
			findMany: async (args) => {
				calls.findMany.push(args)
				return reservations
			},
		},
	}
}

function listByVenue(db, query = { venueId: VENUE_ID }, requestHeaders = headers()) {
	return request(createApp({ db, gatewaySecret: GATEWAY_SECRET, now: () => NOW }))
		.get('/reservation/listByVenue')
		.query(query)
		.set(requestHeaders)
}

test('GET /reservation/listByVenue groups reservations by court sorted by start time', async () => {
	const db = fakeDb({
		reservations: [
			reservation('r1', COURT_2, '2026-12-10T08:00:00Z'),
			reservation('r2', COURT_1, '2026-12-10T09:00:00Z'),
			reservation('r3', COURT_2, '2026-12-10T10:00:00Z', 'CANCELLED'),
		],
	})

	const response = await listByVenue(db, { venueId: VENUE_ID, date: '2026-12-10' })

	assert.equal(response.status, 200)
	assert.equal(response.body.venueName, 'Sportcentrum')
	assert.equal(response.body.date, '2026-12-10')
	assert.deepEqual(response.body.courtList.map((court) => court.name), ['Hřiště 1', 'Hřiště 2'])
	assert.deepEqual(response.body.courtList[0].reservationList.map((item) => item.id), ['r2'])
	assert.deepEqual(response.body.courtList[1].reservationList.map((item) => item.id), ['r1', 'r3'])
	assert.equal(response.body.courtList[1].reservationList[1].status, 'CANCELLED')
	assert.equal(response.body.courtList[1].reservationList[1].cancelledAt, '2026-12-09T10:00:00.000Z')
	assert.equal(response.body.courtList[0].reservationList[0].totalPrice, 200)
	assert.deepEqual(response.body.uuAppErrorMap, {})
})

test('GET /reservation/listByVenue lists courts without reservations with an empty list', async () => {
	const response = await listByVenue(fakeDb(), { venueId: VENUE_ID, date: '2026-12-10' })

	assert.equal(response.status, 200)
	assert.deepEqual(response.body.courtList.map((court) => court.reservationList), [[], []])
})

test('GET /reservation/listByVenue returns an empty courtList for a venue without courts', async () => {
	const db = fakeDb({ venue: { id: VENUE_ID, name: 'Sportcentrum', managerId: MANAGER_ID, courts: [] } })

	const response = await listByVenue(db)

	assert.equal(response.status, 200)
	assert.deepEqual(response.body.courtList, [])
	assert.equal(db.calls.findMany.length, 0)
})

test('GET /reservation/listByVenue queries the Prague day (winter, UTC+1)', async () => {
	const db = fakeDb()

	await listByVenue(db, { venueId: VENUE_ID, date: '2026-12-10' })

	const { where } = db.calls.findMany[0]
	assert.equal(where.venueId, VENUE_ID)
	assert.equal(where.startAt.lt.toISOString(), '2026-12-10T23:00:00.000Z')
	assert.equal(where.endAt.gt.toISOString(), '2026-12-09T23:00:00.000Z')
})

test('GET /reservation/listByVenue queries the Prague day (summer, UTC+2)', async () => {
	const db = fakeDb()

	await listByVenue(db, { venueId: VENUE_ID, date: '2026-07-15' })

	const { where } = db.calls.findMany[0]
	assert.equal(where.endAt.gt.toISOString(), '2026-07-14T22:00:00.000Z')
	assert.equal(where.startAt.lt.toISOString(), '2026-07-15T22:00:00.000Z')
})

test('GET /reservation/listByVenue handles the daylight saving switch days', async () => {
	const db = fakeDb()

	await listByVenue(db, { venueId: VENUE_ID, date: '2026-03-29' })

	const { where } = db.calls.findMany[0]
	assert.equal(where.endAt.gt.toISOString(), '2026-03-28T23:00:00.000Z')
	assert.equal(where.startAt.lt.toISOString(), '2026-03-29T22:00:00.000Z')
})

test('GET /reservation/listByVenue defaults the date to today in Prague', async () => {
	const response = await listByVenue(fakeDb())

	assert.equal(response.body.date, '2026-12-10')
})

test('GET /reservation/listByVenue returns 404 for an unknown venue', async () => {
	const response = await listByVenue(fakeDb({ venue: null }))

	assert.equal(response.status, 404)
	assert.ok(response.body.uuAppErrorMap['reservation/listByVenue/venueDoesNotExist'])
})

test('GET /reservation/listByVenue returns 403 for another manager\'s venue', async () => {
	const response = await listByVenue(fakeDb(), { venueId: VENUE_ID }, headers({ 'x-user-id': OTHER_ID }))

	assert.equal(response.status, 403)
	assert.ok(response.body.uuAppErrorMap['reservation/listByVenue/notAuthorized'])
})

test('GET /reservation/listByVenue returns 403 for a player without the MANAGER role', async () => {
	const response = await listByVenue(fakeDb(), { venueId: VENUE_ID }, headers({ 'x-user-roles': 'PLAYER' }))

	assert.equal(response.status, 403)
})

test('GET /reservation/listByVenue returns 401 without a valid gateway secret or user', async () => {
	const wrongSecret = await listByVenue(fakeDb(), { venueId: VENUE_ID }, headers({ 'x-gateway-secret': 'x'.repeat(40) }))
	const noUser = await listByVenue(fakeDb(), { venueId: VENUE_ID }, headers({ 'x-user-id': 'not-a-uuid' }))

	assert.equal(wrongSecret.status, 401)
	assert.equal(noUser.status, 401)
})

test('GET /reservation/listByVenue validates venueId and date', async () => {
	const missing = await listByVenue(fakeDb(), {})
	const invalid = await listByVenue(fakeDb(), { venueId: 'nope', date: '2026-02-30' })
	const badFormat = await listByVenue(fakeDb(), { venueId: VENUE_ID, date: '10.12.2026' })

	assert.equal(missing.status, 400)
	assert.ok(missing.body.uuAppErrorMap['reservation/listByVenue/invalidDtoIn'].paramMap.missingKeyMap.venueId)
	assert.equal(invalid.status, 400)
	const { invalidValueKeyMap } = invalid.body.uuAppErrorMap['reservation/listByVenue/invalidDtoIn'].paramMap
	assert.ok(invalidValueKeyMap.venueId && invalidValueKeyMap.date)
	assert.equal(badFormat.status, 400)
})

test('GET /reservation/listByVenue warns about unsupported keys', async () => {
	const response = await listByVenue(fakeDb(), { venueId: VENUE_ID, foo: 'bar' })

	assert.equal(response.status, 200)
	assert.deepEqual(response.body.uuAppErrorMap['reservation/listByVenue/unsupportedKeys'].paramMap, { unsupportedKeyList: ['foo'] })
})
