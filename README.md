# Solar care

A daily list for a rooftop solar installer in India: which complaint has to be answered first, which systems make less power than they should, and which free visits are due.

> **Tested only on made-up homes.** The complaint deadlines come from news reports, not from the government order itself. Check the order before you rely on a date.

Status: second version, 24 December 2026.

## Use it

Open [the live page](https://rajak73.github.io/solar-care/), or `dist/solar-care.html` from a clone, in a browser. It needs no server and no account. What you type stays in that browser: the page's own security rule blocks every connection. "Open in WhatsApp" opens a drafted message, and you send it yourself.

Add homes (name, area, kW, start date, phone) and readings from an Excel file, a CSV file or a paste. A reading is a name, a date and the running total on the meter. Units for a period work too: name, from, to, units. When two families share a name, write the area too, like "Ramesh Kumar (Hajipur)".

Clearing the browser erases what you typed, so save a backup file.

## What it does

- Lists what needs you today: complaints that are late or due within two days, then likely faults, other open complaints, weak systems and visits.
- Shows the units each weak system loses in a month, and what they are worth at the price per unit you enter.
- Drafts messages and a short report for each family in English or Hindi.
- Offers paid care to homes whose five free years are over.

## How it finds a weak system

It compares each home with the middle home nearby over the same dates, per kW. Neighbours share the weather, so a cloudy month blames nobody. At least four other homes in the area need a reading for the same dates. Without them it only flags a system that made no power, or under about 1.1 units per kW a day, which is too low for any month.

- Under 80% of neighbours is weak, and under 40% is a likely fault. These marks are our choice and need tuning on real homes.
- If a whole area is low, it says so instead of naming one home. The mark is 9% use of capacity, the figure CEEW gives for poor upkeep.

`npm run simulate` tests this on 15,000 made-up homes. It finds at least 95% of the planted faults. False alarms are 0.2% when roofs differ by about 7%, and 4% when they differ by about 12%. The planted faults are large ones, so real results will be lower.

## Running meter totals

Installers rarely read every home on the same day. The tool spreads each total over the days since the last one and adds the days up into calendar months, so that neighbours can be compared. A month counts once at least 20 of its days are covered. This blurs the edges between two months a little.

It never counts a total that went down, or a gap of more than 45 days. It shows a note instead.

## Complaint days

The steps come from [press reports](https://solarquarter.com/2026/06/25/mnre-introduces-strict-sop-to-address-consumer-complaints-against-solar-vendors-under-pm-surya-ghar-scheme/) on the ministry's order of 22 June 2026. Reports differ on 7 or 8 days for the first answer, so this uses 7. Read the order itself before a paying customer relies on it.

## Next

1. Get readings for 50 homes from one installer and see whether the flagged homes really have a problem.
2. Read the inverter apps directly, so nobody types readings.
3. Ask a Hindi speaker who works with families to read the messages.

`npm test` runs the checks. `npm run build` makes the single page again. There are no dependencies.
