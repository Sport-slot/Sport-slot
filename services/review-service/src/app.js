import express from 'express'
import { errorHandler, notFound } from '@sportslot/api-format'
import { createReviewCreateRouter } from './routes/reviewCreate.js'
import { createReviewListByVenueRouter } from './routes/reviewListByVenue.js'

export function createApp({ db, gatewaySecret = process.env.GATEWAY_SECRET, now } = {}) {
	const app = express()
	app.use(express.json())
	app.get('/health', (_req, res) => {
		res.json({ status: 'ok', service: 'review-service' })
	})
	if (db) {
		app.use('/review', createReviewCreateRouter({ db, gatewaySecret, now }))
		app.use('/review', createReviewListByVenueRouter({ db }))
	}
	app.use(notFound)
	app.use(errorHandler)
	return app
}
