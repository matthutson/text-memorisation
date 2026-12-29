import React, { useLayoutEffect, useState } from 'react';
import { Dialog } from '@radix-ui/themes';

/**
 * A sheet with its title and a way out that never scroll away. Some phone
 * browsers lay their own toolbar over the foot of the page, so whatever they
 * cover is measured and the sheet is lifted clear of it.
 */
export default function Sheet({ title, foot, onClose, maxWidth = '560px', className = '', children }) {
  const [sheet, setSheet] = useState(null); // state, as it's put on the page a moment after this is

  useLayoutEffect(() => {
    const view = window.visualViewport;
    const scroller = sheet?.closest('.rt-BaseDialogScroll');
    if (!view || !scroller) return undefined;
    const fit = () => {
      if (view.scale > 1.01) return; // zoomed in: what's out of sight is meant to be
      const covered = Math.max(0, scroller.getBoundingClientRect().bottom - (view.offsetTop + view.height));
      sheet.style.setProperty('--sheet-covered', `${Math.round(covered)}px`);
      sheet.style.setProperty('--sheet-room', `${Math.round(view.height)}px`);
    };
    fit();
    view.addEventListener('resize', fit);
    view.addEventListener('scroll', fit);
    return () => {
      view.removeEventListener('resize', fit);
      view.removeEventListener('scroll', fit);
    };
  }, [sheet]);

  return (
    <Dialog.Content ref={setSheet} maxWidth={maxWidth} className={`filter-sheet ${className}`} aria-describedby={undefined} onOpenAutoFocus={event => event.preventDefault()}>
      <div className="filter-head">
        <Dialog.Title mb="0" className="filter-title">{title}</Dialog.Title>
        <button type="button" className="sheet-close" aria-label="Close" onClick={onClose}>
          <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" /></svg>
        </button>
      </div>
      <div className="filter-body">{children}</div>
      {foot && <div className="filter-foot">{foot}</div>}
    </Dialog.Content>
  );
}
