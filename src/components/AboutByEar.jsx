import React from 'react';
import { Dialog } from '@radix-ui/themes';
import Sheet from './Sheet';
import { BY_EAR } from '../data/byEar';

/** Why people learn this way, and what to try. There for anyone who wants it. */
export default function AboutByEar({ onClose }) {
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Sheet title="Learning by ear" maxWidth="520px" onClose={onClose}>
        {BY_EAR.intro.map(text => <p key={text} className="ses-text ear-intro">{text}</p>)}
        {BY_EAR.ideas.map(idea => (
          <section key={idea.title} className="ear-idea">
            <h3>{idea.title}</h3>
            <p className="ses-text">{idea.why}</p>
            <p className="ear-practice"><strong>Practice</strong>{idea.practice}</p>
          </section>
        ))}
        <p className="ear-thanks">{BY_EAR.thanks}</p>
        {BY_EAR.sources.map(source => <a key={source.url} className="word-source" href={source.url} target="_blank" rel="noopener noreferrer">{source.title}</a>)}
      </Sheet>
    </Dialog.Root>
  );
}
