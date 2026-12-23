import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import { renderToString } from 'react-dom/server';
import ReferenceHorrorPage from '../src/app/dashboard/horror/reference/page';

test('reference page honestly labels manual handoff and unavailable renderer', () => {
  const markup = renderToString(React.createElement(ReferenceHorrorPage));
  assert.match(markup, /Claude’ga ulanmagan/);
  assert.match(markup, /to‘liq video hali tayyor emas/);
  assert.match(markup, /Flow ishlatmaydi/);
  assert.match(markup, /Alohida ish yaratish/);
  assert.doesNotMatch(markup, /MP4 yuklab olish|Animatsiyani yaratish/);
});
