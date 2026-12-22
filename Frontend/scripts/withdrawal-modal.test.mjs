import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';

const artworkSrc = await readFile(new URL('../src/Pages/MyEarnings/WithdrawalArtwork.jsx', import.meta.url), 'utf8');
const artworkCss = await readFile(new URL('../src/Pages/MyEarnings/withdrawal-artwork.css', import.meta.url), 'utf8');
const earningsSrc = await readFile(new URL('../src/Pages/MyEarnings/MyEarnings.jsx', import.meta.url), 'utf8');
const cssSrc = await readFile(new URL('../src/Pages/MyEarnings/MyEarnings.css', import.meta.url), 'utf8');

test('supplied withdrawal SVG assets are present, scalable, and free of text, scripts, or raster images', async () => {
  for (const name of ['withdrawal-review.svg', 'withdrawal-processing.svg', 'withdrawal-success.svg']) {
    const svg = await readFile(new URL(`../src/assets/withdrawal/${name}`, import.meta.url), 'utf8');
    assert.match(svg, /<svg[^>]+viewBox="0 0 120 120"/, `${name} missing scalable viewBox`);
    assert.doesNotMatch(svg, /<text|<script|<image|<filter|foreignObject|\bon\w+=/i, `${name} contains disallowed SVG markup`);
  }
});

test('WithdrawalArtwork maps explicit states and limits confirmation ripple to completed payouts', () => {
  assert.match(artworkSrc, /withdrawal-review\.svg/);
  assert.match(artworkSrc, /withdrawal-processing\.svg/);
  assert.match(artworkSrc, /withdrawal-success\.svg/);
  assert.match(artworkSrc, /completed:\s*success/);
  assert.match(artworkSrc, /state === 'completed' && <span className="zp-withdrawal-ripple"/);
  assert.match(artworkSrc, /aria-hidden="true"/);
  assert.match(artworkCss, /prefers-reduced-motion:\s*reduce/);
});

test('withdrawal modal restores viewport centering, explicit status mapping, and clean user-facing copy', () => {
  // Overrides global * { margin: 0 } reset across desktop and mobile
  assert.match(cssSrc, /\.af-dialog\.ep-withdraw-dialog\s*\{[^}]*position:\s*fixed;[^}]*inset:\s*0;[^}]*margin:\s*auto;/s);
  assert.match(cssSrc, /border-radius:\s*20px;/);
  assert.match(cssSrc, /max-height:\s*calc\(100dvh - 32px\);/);
  assert.doesNotMatch(cssSrc, /margin:\s*auto 0 0;/);

  // Explicit status mapping & artwork usage
  assert.match(earningsSrc, /normalized === 'SUCCESS' \|\| normalized === 'COMPLETED'/);
  assert.match(earningsSrc, /normalized === 'FAILED' \|\| normalized === 'REJECTED'/);
  assert.match(earningsSrc, /<WithdrawalArtwork state="review" \/>/);
  assert.match(earningsSrc, /<WithdrawalArtwork state=\{resultState\} \/>/);
  assert.match(earningsSrc, /Your withdrawal request is being processed\. You can track its status in Withdrawal History\./);
  assert.match(earningsSrc, /Currently unavailable/);
  assert.doesNotMatch(earningsSrc, /Bank destination and verification details are unavailable from the current account service\./);
  assert.match(earningsSrc, /Withdraw all/);
  assert.match(earningsSrc, /Confirm withdrawal/);
  assert.match(earningsSrc, /Submitting…/);
  assert.match(earningsSrc, /restoreFocusTo=\{withdrawButtonRef\}/);
  assert.doesNotMatch(earningsSrc, /new Audio|<audio/i);
});
