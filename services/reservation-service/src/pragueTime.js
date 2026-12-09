const TIME_ZONE = 'Europe/Prague'

const formatter = new Intl.DateTimeFormat('en-US', {
	timeZone: TIME_ZONE,
	hourCycle: 'h23',
	year: 'numeric',
	month: '2-digit',
	day: '2-digit',
	hour: '2-digit',
	minute: '2-digit',
	second: '2-digit',
})

export function toPragueLocal(instant) {
	const parts = Object.fromEntries(formatter.formatToParts(instant).map((part) => [part.type, part.value]))
	const date = `${parts.year}-${parts.month}-${parts.day}`
	return {
		date,
		dayOfWeek: new Date(`${date}T00:00:00Z`).getUTCDay() || 7,
		minutes: Number(parts.hour) * 60 + Number(parts.minute),
		seconds: Number(parts.second),
	}
}

export function minutesOfTime(time) {
	return time.getUTCHours() * 60 + time.getUTCMinutes()
}

export function formatMinutes(minutes) {
	return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

// Okamžik, kdy v Praze začíná daný den (půlnoc místního času), jako Date v UTC.
export function pragueDayStart(date) {
	const [year, month, day] = date.split('-').map(Number)
	const utcMidnight = Date.UTC(year, month - 1, day)
	// Praha je UTC+1 nebo UTC+2; přechod času je ve 2:00, takže místní půlnoc vždy existuje.
	for (const offsetHours of [1, 2]) {
		const candidate = new Date(utcMidnight - offsetHours * 3600000)
		const local = toPragueLocal(candidate)
		if (local.date === date && local.minutes === 0) return candidate
	}
	throw new Error(`Cannot resolve the start of ${date} in ${TIME_ZONE}`)
}

export function nextDate(date) {
	return new Date(Date.parse(`${date}T00:00:00Z`) + 86400000).toISOString().slice(0, 10)
}
