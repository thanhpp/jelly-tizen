import {shuffled} from '../utils/shuffled';
import {TYPES, clientFits, exactCount, isSet, nextRelax, queryFor} from './shufflePick.js';

const PICK_FIELDS = 'Overview,Genres,RunTimeTicks,ProductionYear,OfficialRating,CommunityRating,ImageTags,BackdropImageTags,UserData,RecursiveItemCount,PrimaryImageAspectRatio,ProviderIds';
const ART_FIELDS = 'Genres,BackdropImageTags,ProviderIds';

const EXCLUDED_LIBRARY_TYPES = new Set(['books', 'playlists', 'livetv', 'boxsets', 'music', 'homevideos', 'photos']);
const EXCLUDED_LIBRARY_NAMES = new Set(['folders', 'recordings']);
// A mixed content library holds movies and shows together, and the server says so by sending
// no collection type. Its count decides whether it shows.
const MIXED_LIBRARY_TYPES = new Set(['', 'mixed', 'unknown']);

const typeOfLibrary = (library) => String(library?.CollectionType || '').trim().toLowerCase();

const isCandidate = (library) => {
	const collectionType = typeOfLibrary(library);
	if (EXCLUDED_LIBRARY_TYPES.has(collectionType)) return false;
	if (EXCLUDED_LIBRARY_NAMES.has(String(library?.Name || '').trim().toLowerCase())) return false;
	return MIXED_LIBRARY_TYPES.has(collectionType) || collectionType === 'movies' || collectionType === 'tvshows';
};

const totalOf = (result) => (result && typeof result.TotalRecordCount === 'number' ? result.TotalRecordCount : null);

const countQuery = (type, parentId) => ({
	IncludeItemTypes: TYPES[type],
	Recursive: true,
	Limit: 0,
	EnableTotalRecordCount: true,
	...(parentId ? {ParentId: parentId} : null)
});

// Movies and shows the viewer can reach, for the first question's hints. Null where a server can't say.
export const fetchTypeCounts = async ({api}) => {
	const count = async (type) => totalOf(await api.getItems(countQuery(type)).catch(() => null));
	const [movie, show] = await Promise.all([count('movie'), count('show')]);
	return {movie, show, either: movie != null && show != null ? movie + show : null};
};

// Every library that can hold movies or shows, counted once for what it can hold: `_movies` and `_shows`
// (null when the server wouldn't say) and `_mixed` for one that holds both. librariesFor picks the ones for a type.
export const fetchPickLibraries = async ({api}) => {
	const all = ((await api.getLibraries()) || {}).Items || [];
	const counted = await Promise.all(all.filter(isCandidate).map(async (library) => {
		const libraryApi = api;
		const collectionType = typeOfLibrary(library);
		const mixed = MIXED_LIBRARY_TYPES.has(collectionType);
		const count = (type) => libraryApi.getItems(countQuery(type, library.Id)).then(totalOf, () => null);
		const [movies, shows] = await Promise.all([
			mixed || collectionType === 'movies' ? count('movie') : 0,
			mixed || collectionType === 'tvshows' ? count('show') : 0
		]);
		if (movies === 0 && shows === 0) return null;
		return {...library, _movies: movies, _shows: shows, _mixed: mixed, _shuffleLabel: library.Name};
	}));
	return counted.filter(Boolean);
};

// One random batch for the answers, as {items, total, fetched}.
const fetchBatch = async ({api, a, skip, fields}) => {
	const q = queryFor(a, skip, fields);
	const result = (await api.getItems(q)) || {};
	const items = result.Items || [];
	return {items, total: totalOf(result) ?? items.length, fetched: items.length};
};

export const fetchGenreNames = async ({api, a, library}) => {
	const types = TYPES[a.type] || TYPES.either;
	const libraryId = library ? library.Id : null;
	const list = ((await api.getGenres(libraryId, types)) || {}).Items || [];
	const names = [];
	list.forEach((genre) => {
		const name = genre && genre.Name;
		if (name && names.indexOf(name) < 0) names.push(name);
	});
	return names.sort((x, y) => x.localeCompare(y));
};

// A random sample for the type and library to draw the genre tiles with.
export const fetchGenreSample = ({api, a}) =>
	fetchBatch({api, a: {type: a.type, library: a.library}, skip: {}, fields: ART_FIELDS})
		.then((batch) => batch.items.filter((it) => it.BackdropImageTags && it.BackdropImageTags.length), () => []);

// Each genre with a title from it, preferring one no other tile has taken yet.
export const genreTiles = (names, sample) => {
	const used = {};
	return names.map((name) => {
		const has = (it) => (it.Genres || []).indexOf(name) >= 0;
		let item = null;
		for (let i = 0; i < sample.length && !item; i++) if (has(sample[i]) && !used[sample[i].Id]) item = sample[i];
		for (let i = 0; i < sample.length && !item; i++) if (has(sample[i])) item = sample[i];
		if (item) used[item.Id] = true;
		return {name, item};
	});
};

// The ids of the shows the viewer is partway through: those in Next Up and those with an episode to resume
// A list that fails counts as empty.
const fetchNextUpShows = async ({api}) => {
	const items = (result) => (result && result.Items) || [];
	const list = await Promise.all([
		api.getNextUp(100).then(items, () => []),
		api.getResumeItems(100).then(items, () => [])
	]).then((lists) => lists[0].concat(lists[1]));
	const ids = {};
	list.forEach((it) => {
		if (it && it.SeriesId) ids[it.SeriesId] = true;
	});
	return ids;
};

// The pick for the answers: matches in random order, how many there are when that's certain, and the
// answers dropped to find any. Answers drop one at a time until something matches or none are left.
export const fetchPick = async ({api, a}) => {
	const skip = {};
	const relaxed = [];
	const nextUp = isSet(a.progress) ? fetchNextUpShows({api}) : Promise.resolve(null);
	for (;;) {
		const [batch, shows] = await Promise.all([fetchBatch({api, a, skip, fields: PICK_FIELDS}), nextUp]);
		const matches = batch.items.filter((it) => clientFits(it, a, skip, shows));
		const k = matches.length ? null : nextRelax(a, skip);
		const started = !skip.progress && a.progress === 'started';
		if (!k) return {matches: started ? shuffled(matches) : matches, count: exactCount(a, skip, batch, matches.length), relaxed};
		skip[k] = true;
		relaxed.push(k);
	}
};
