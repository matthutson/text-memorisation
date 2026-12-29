import React from 'react';
import { Dialog } from '@radix-ui/themes';
import Sheet from './Sheet';

/** Why the app exists, in the words of the person who made it. A draft until they say so. */
export default function WhyDialog({ onClose }) {
  return (
    <Dialog.Root open onOpenChange={(open) => { if (!open) onClose(); }}>
      <Sheet title="Why this exists" maxWidth="520px" onClose={onClose}>
        <p className="ses-note">A draft made from your own words, for you to change. Only you can see it.</p>
        <div className="why">
          <p>I’ve been made to feel small, more than once, for not knowing something about music. When I was a boy buying guitar strings, I was asked what gauge I wanted, and I didn’t know what the word meant.</p>
          <p>Music takes skill and knowledge, and both are worth having. Nobody should be ashamed of not having them yet.</p>
          <p>So this is for enjoying music as much as you’re able to, in a way that’s mindful of the people around you. It asks as much of you as it can, because getting good at this is a joy.</p>
          <p>The tradition here deserves respect. It was also made by artists who were desperate to try something new. Both are true, and there’s room for you in it.</p>
          <p>I got there in the end. I could have got there sooner if somebody had taken the time to help me. This is me taking the time.</p>
        </div>
      </Sheet>
    </Dialog.Root>
  );
}
