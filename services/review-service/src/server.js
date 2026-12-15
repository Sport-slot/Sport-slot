import { createApp } from './app.js'
import { createDb } from './db.js'

const port = Number(process.env.REVIEW_SERVICE_PORT ?? 4004)

const db = createDb()

const server = createApp({ db }).listen(port, () => {
	console.log(`review-service listening on http://localhost:${port}`)
})

function shutdown() {
	server.close(async () => {
		await db.$disconnect()
	})
}

process.once('SIGINT', shutdown)
process.once('SIGTERM', shutdown)
