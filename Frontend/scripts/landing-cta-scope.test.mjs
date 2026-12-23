import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = (path) => new URL(`../src/${path}`, import.meta.url);

test('Home and About retain their page-specific CTAs and How It Works has the redesigned CTA', async () => {
  const [home, about, aboutCta, how, sharedWaves] = await Promise.all([
    readFile(source('Pages/Home/HomeSections.jsx'), 'utf8'),
    readFile(source('Pages/About/AboutPage.jsx'), 'utf8'),
    readFile(source('Pages/About/FinalAboutCta.jsx'), 'utf8'),
    readFile(source('Pages/Howitworkspage/Howitworkspage.jsx'), 'utf8'),
    readFile(source('Components/CtaDecorativeWaves.jsx'), 'utf8'),
  ]);

  assert.match(home, /function FinalMembershipCTA\(\)/);
  assert.match(home, /<FinalMembershipCTA \/>/);
  assert.match(home, /Shop\. Share\. Grow\./);
  assert.match(home, /No wallet or coupon amounts are included/);
  assert.match(home, /zp-final-decoration/);
  assert.match(home, /className="zp-button zp-lime join-zaylope-action" to=\{'\/register'\}><JoinZayloPeLabel \/><\/Link>/);
  assert.match(home, /className="zp-button zp-final-secondary" to=\{'\/membership'\}>Explore Membership <Icon name="arrow"\/>/);
  assert.doesNotMatch(home, /FinalRegistrationCta/);

  assert.match(about, /lazy\(\(\) => import\('\.\/FinalAboutCta'\)\)/);
  assert.match(about, /<FinalAboutCta \/>/);
  assert.match(aboutCta, /Your journey starts with a good find\./);
  assert.match(aboutCta, /Explore membership/);
  assert.match(aboutCta, /final-cta-visual/);

  assert.match(how, /className="how-next"/);
  assert.match(how, /TAKE THE NEXT STEP/);
  assert.match(how, /Ready to become a ZayloPe member\?/);
  assert.match(how, /Explore membership benefits and start your journey\./);
  assert.match(how, /Review membership terms before joining\./);
  assert.match(how, /Eligibility and programme conditions apply\. Earnings are not guaranteed\./);
  assert.match(how, /to=\{'\/membership'\}>[\s\S]*?Explore Membership/);
  assert.match(how, /to=\{'\/register'\}>[\s\S]*?<JoinZayloPeLabel \/>/);
  assert.match(how, /<CtaDecorativeWaves className="how-next-waves" \/>/);
  assert.equal((sharedWaves.match(/<svg\b/g) ?? []).length, 1);
  assert.equal((sharedWaves.match(/WAVE_OFFSETS\.map/g) ?? []).length, 2);
  const waveOffsets = sharedWaves.match(/const WAVE_OFFSETS = \[([^\]]+)\]/)?.[1].split(',') ?? [];
  assert.equal(waveOffsets.length, 6);
  assert.match(sharedWaves, /stopOpacity="0\.32"/);
  assert.doesNotMatch(how, /existing registration and verification flow/);
  assert.doesNotMatch(how, /FinalRegistrationCta/);
});

test('the approved CTA is exclusive to Membership and keeps its disclosure and decorative art', async () => {
  const [home, about, how, membership, cta, css] = await Promise.all([
    readFile(source('Pages/Home/HomeSections.jsx'), 'utf8'),
    readFile(source('Pages/About/AboutPage.jsx'), 'utf8'),
    readFile(source('Pages/Howitworkspage/Howitworkspage.jsx'), 'utf8'),
    readFile(source('Pages/Membership/MembershipPage.jsx'), 'utf8'),
    readFile(source('Components/FinalRegistrationCta.jsx'), 'utf8'),
    readFile(source('Components/FinalRegistrationCta.css'), 'utf8'),
  ]);

  assert.doesNotMatch(home + about + how, /FinalRegistrationCta/);
  assert.match(membership, /<FinalRegistrationCta/);
  assert.match(membership, /Earnings are not guaranteed\./);
  assert.match(cta, /Review membership terms before joining/);
  assert.match(cta, /<CtaDecorativeWaves className="zp-registration-cta-waves" \/>/);

  assert.match(cta, /from 'lucide-react'/);
  assert.match(cta, /zp-registration-cta-decoration-bag/);
  assert.match(cta, /zp-registration-cta-decoration-coin/);
  assert.match(css, /\.membership-page \.zp-registration-cta/);
  assert.doesNotMatch(css, /\.home-below|\.about-page/);
  assert.match(css, /color: #d3e5d7/);
  assert.match(css, /justify-self: end/);
  assert.match(css, /justify-self: center/);
  assert.match(css, /\.zp-registration-cta-disclosure\s*\{[^}]*border-top/s);
  assert.match(css, /@media \(max-width: 390px\)[\s\S]*?\.zp-registration-cta-disclosure\s*\{[\s\S]*?width: calc\(100% - 80px\)/);
});

test('Home final CTA uses the existing 20px Join ZayloPe icon label and spacing', async () => {
  const [home, homeCss, label, labelCss] = await Promise.all([
    readFile(source('Pages/Home/HomeSections.jsx'), 'utf8'),
    readFile(source('Pages/Home/HomeSections.css'), 'utf8'),
    readFile(source('Components/JoinZayloPeLabel.jsx'), 'utf8'),
    readFile(source('Components/JoinZayloPeLabel.css'), 'utf8'),
  ]);

  assert.match(home, /className="zp-button zp-lime join-zaylope-action" to=\{'\/register'\}><JoinZayloPeLabel \/><\/Link>/);
  assert.match(homeCss, /\.home-below\.zp-home \.zp-final \.zp-lime \.join-zaylope-icon \{ width: 20px; height: 20px; \}/);
  assert.match(labelCss, /gap: 10px/);
  assert.match(labelCss, /color: currentColor/);
  assert.match(label, /size=\{20\}/);
  assert.match(label, /strokeWidth=\{2\.5\}/);
});
