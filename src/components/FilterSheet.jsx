import React, { useMemo } from 'react';
import { Dialog } from '@radix-ui/themes';
import { ControlButton } from './Controls';
import { Explain } from './Words';
import { FACETS, NO_FILTERS, passes } from '../data/facets';

// The word for the heading itself, for those whose choices need no explaining
const ABOUT = { tonic: ['Key'], level: ['Common'], mode: ['Mode'] };

/**
 * Every way of narrowing the songs, in one place. Each choice says how many
 * songs it would show with the rest as they are, and one that would show
 * nothing cannot be pressed. It slides up from the foot of a phone.
 */
export default function FilterSheet({ isOpen, onOpenChange, songs, facetsOf, filters, onChange, genres, genreId, onGenre, inGenre, shownCount }) {
  // Counted only while it can be seen
  const counts = useMemo(() => {
    if (!isOpen) return null;
    const found = { genre: { all: 0 } };
    for (const facet of FACETS) found[facet.id] = {};
    const chosen = songs.filter(song => inGenre(song, genreId));
    for (const facet of FACETS) {
      for (const song of chosen) {
        const facets = facetsOf(song);
        if (!passes(facets, filters, facet.needsAll ? null : facet.id)) continue;
        for (const id of new Set(facets[facet.id])) found[facet.id][id] = (found[facet.id][id] || 0) + 1;
      }
    }
    const open = songs.filter(song => passes(facetsOf(song), filters));
    found.genre.all = open.length;
    // What none of these songs is, whatever is chosen, is left out altogether
    found.here = Object.fromEntries(FACETS.map(facet => [facet.id, new Set(songs.flatMap(song => facetsOf(song)[facet.id]))]));
    for (const genre of genres) found.genre[genre.id] = open.filter(song => inGenre(song, genre.id)).length;
    return found;
  }, [isOpen, songs, facetsOf, filters, genres, genreId, inGenre]);

  const toggle = (facetId, id) => {
    const list = filters[facetId];
    onChange({ ...filters, [facetId]: list.includes(id) ? list.filter(item => item !== id) : [...list, id] }, `${facetId}:${id}`);
  };
  const isFiltered = genreId !== 'all' || FACETS.some(facet => filters[facet.id].length > 0);

  const chip = ({ key, label, count, isOn, onClick }) => (
    <ControlButton key={key} className="filter-chip" isOn={isOn} disabled={!isOn && !count} onClick={onClick}>
      {label} <span className="filter-count">{(count || 0).toLocaleString()}</span>
    </ControlButton>
  );

  return (
    <Dialog.Root open={isOpen} onOpenChange={onOpenChange}>
      <Dialog.Content maxWidth="560px" className="filter-sheet" aria-describedby={undefined} onOpenAutoFocus={event => event.preventDefault()}>
        <Dialog.Title mb="0" className="filter-title">Filter</Dialog.Title>
        <div className="filter-body">
          {counts && (
            <>
              <section>
                <h3 className="filter-heading">Genre</h3>
                <div className="filter-chips" role="group" aria-label="Genre">
                  {chip({ key: 'all', label: 'All', count: counts.genre.all, isOn: genreId === 'all', onClick: () => onGenre('all') })}
                  {genres.map(genre => chip({
                    key: genre.id, label: genre.name, count: counts.genre[genre.id], isOn: genreId === genre.id,
                    onClick: () => onGenre(genreId === genre.id ? 'all' : genre.id)
                  }))}
                </div>
              </section>
              {FACETS.filter(facet => counts.here[facet.id].size > 0).map(facet => (
                <section key={facet.id}>
                  <div className="filter-heading-row">
                    <h3 className="filter-heading">{facet.label}</h3>
                    {['type', 'level', 'tonic', 'mode'].includes(facet.id) && (
                      <Explain word={[...(ABOUT[facet.id] || []), ...facet.options.map(option => option.id).filter(id => counts.here[facet.id].has(id))]}>
                        {facet.id === 'type' || facet.id === 'mode' ? 'Hear them' : 'What’s this?'}
                      </Explain>
                    )}
                  </div>
                  <div className="filter-chips" role="group" aria-label={facet.label}>
                    {facet.options.filter(option => counts.here[facet.id].has(option.id) || filters[facet.id].includes(option.id)).map(option => chip({
                      key: option.id, label: option.label, count: counts[facet.id][option.id],
                      isOn: filters[facet.id].includes(option.id), onClick: () => toggle(facet.id, option.id)
                    }))}
                  </div>
                </section>
              ))}
            </>
          )}
        </div>
        <div className="filter-foot">
          <ControlButton disabled={!isFiltered} onClick={() => { onChange(NO_FILTERS, 'clear'); onGenre('all'); }}>Clear all</ControlButton>
          <ControlButton isOn onClick={() => onOpenChange(false)}>
            {shownCount ? `Show ${shownCount.toLocaleString()}` : 'Nothing matches'}
          </ControlButton>
        </div>
      </Dialog.Content>
    </Dialog.Root>
  );
}
