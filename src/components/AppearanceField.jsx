import React from 'react';
import { Field, Segments } from './Controls';
import { APPEARANCES, chooseAppearance, useAppearance } from '../hooks/useAppearance';
import { track } from '../utils/usage';

/** Light, dark or the device's own setting, the same wherever it is offered */
export default function AppearanceField() {
  const { appearance } = useAppearance();
  return (
    <Field label="Appearance" wide>
      <Segments options={APPEARANCES} value={appearance} aria-label="Appearance" onChange={(id) => { chooseAppearance(id); track('theme', id); }} />
    </Field>
  );
}
