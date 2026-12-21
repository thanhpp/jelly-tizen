// The collections, genres and playlists given a home row of their own. Each is a row in the home
// layout with the id the other clients build for it, so the layout reads the same everywhere.

export const PICK_SOURCES = {
	collections: {section: 'collection', gate: 'displayCollectionsRows'},
	genres: {section: 'genre', gate: 'displayGenresRows'},
	playlists: {section: 'playlist', gate: 'displayPlaylistsRows'}
};

export const isPickedRow = (row) => Boolean(row && PICK_SOURCES[row.source] && row.itemId);

const itemKey = (row) => String(row.itemId).toLowerCase();

// The rows found in the lists, joined to the arranged ones by item, so a row the plugin saved under
// another address of the server is still found. The saved row stays with its name kept
// current, and copies an older version of the app added are folded into it. Only a row under the list's
// own address is dropped as gone, and a list that came back empty proves nothing, since a failed request
// looks the same. What's new comes back in added, switched off.
export const mergeFoundRows = (rows, found) => {
	const lists = {};
	found.forEach((row) => {
		const key = `${row.source} ${serverKey(row.serverUrl)}`;
		(lists[key] = lists[key] || {source: row.source, serverUrl: row.serverUrl, items: []}).items.push(row);
	});
	let kept = rows;
	const added = [];
	let changed = false;
	Object.keys(lists).forEach((key) => {
		const {source, serverUrl, items} = lists[key];
		const onServer = (row) => isSameServer(row.serverUrl, serverUrl);
		const ofList = (row) => isPickedRow(row) && row.source === source;
		const byItem = {};
		kept.forEach((row, i) => {
			if (ofList(row)) {
				(byItem[itemKey(row)] = byItem[itemKey(row)] || []).push(i);
			}
		});
		const next = kept.slice();
		const keep = {};
		const folded = {};
		const seen = {};
		items.forEach((item) => {
			// Paging while the library changes can list an item twice.
			if (seen[itemKey(item)]) return;
			seen[itemKey(item)] = true;
			const matches = byItem[itemKey(item)];
			if (!matches) {
				added.push(item);
				return;
			}
			const foreignOn = (i) => kept[i].enabled && !onServer(kept[i]);
			const pick = matches.find(foreignOn) ?? matches.find((i) => kept[i].enabled) ?? matches[0];
			matches.forEach((i) => {
				if (i !== pick && !foreignOn(i)) folded[i] = true;
			});
			keep[pick] = true;
			if (kept[pick].name !== item.name) {
				next[pick] = {...kept[pick], name: item.name};
				changed = true;
			}
		});
		kept = next.filter((row, i) => keep[i] || !(folded[i] || (ofList(row) && onServer(row))));
		if (kept.length !== next.length) changed = true;
	});
	return {rows: kept, added, changed};
};

const withoutTrailingSlash = (url) => String(url || '').trim().replace(/\/+$/, '');

// Clients spell the same server with and without a trailing slash.
export const serverKey = (url) => withoutTrailingSlash(url).toLowerCase();

export const isSameServer = (a, b) => serverKey(a) === serverKey(b);

export const makePickedRow = ({source, serverUrl, itemId, name}, enabled, order) => {
	const server = withoutTrailingSlash(serverUrl);
	return {
		id: `pluginDynamic:${source}:${server}:${PICK_SOURCES[source].section}:${itemId}`,
		name,
		enabled,
		order,
		source,
		serverUrl: server,
		itemId
	};
};

// A Seerr discover slider given a home row. Its section is the slider's id and its item the
// slider's type, so a slider that was replaced by one of another type isn't mistaken for it.
export const makeSeerrSliderRow = ({serverUrl, sliderId, sliderType, name}, enabled, order) => {
	const server = withoutTrailingSlash(serverUrl);
	return {
		id: `pluginDynamic:seerr:${server}:${sliderId}:${sliderType}`,
		name,
		enabled,
		order,
		source: 'seerr',
		serverUrl: server,
		sliderId: String(sliderId),
		sliderType: String(sliderType)
	};
};

export const isSeerrSliderRow = (row) => Boolean(row && row.source === 'seerr' && row.sliderId);

// A picked row answers to the switch of the list it came from.
export const isPickedRowShown = (row, settings) => Boolean(settings[PICK_SOURCES[row.source].gate]);
