export const SITE_URL = 'https://hyper-test-venu.vercel.app';
export const SOCIAL_IMAGE_URL = `${SITE_URL}/og-zaylope.png`;

const publicPages = {
  '/': {
    title: 'ZayloPe – Shop, Share & Earn',
    description: 'Explore ZayloPe membership, product discovery and the planned sharing journey.',
    breadcrumb: null,
  },
  '/about': {
    title: 'About ZayloPe | Our Approach',
    description: 'Learn about ZayloPe and its planned approach to product discovery, thoughtful sharing and eligible affiliate opportunities.',
    breadcrumb: 'About Us',
  },
  '/how-it-works': {
    title: 'How It Works | ZayloPe',
    description: 'Understand the planned journey from product discovery and sharing to qualifying orders and approved commissions.',
    breadcrumb: 'How It Works',
  },
  '/membership': {
    title: 'Membership | ZayloPe',
    description: 'Review ZayloPe membership fees, eligibility conditions and the registration process before applying.',
    breadcrumb: 'Membership',
  },
  '/privacy-policy': {
    title: 'Privacy Policy | ZayloPe',
    description: 'Read the ZayloPe Privacy Policy and learn how personal information is handled.',
    breadcrumb: 'Privacy Policy',
  },
  '/privacy': {
    title: 'Privacy Policy | ZayloPe',
    description: 'Read the ZayloPe Privacy Policy and learn how personal information is handled.',
    breadcrumb: 'Privacy Policy',
    canonicalPath: '/privacy-policy',
  },
};

const privatePages = {
  '/login': ['Log in | ZayloPe', 'Sign in to your ZayloPe account.'],
  '/register': ['Register | ZayloPe', 'Continue the existing ZayloPe registration and verification process.'],
  '/create-password': ['Create Password | ZayloPe', 'Complete password setup for your account.'],
  '/forgot-password': ['Recover Account | ZayloPe', 'Continue the account recovery process.'],
  '/forgot-password/verify': ['Verify Recovery Code | ZayloPe', 'Verify your account recovery request.'],
  '/reset-password': ['Reset Password | ZayloPe', 'Continue the authorized password reset process.'],
  '/change-password': ['Change Password | ZayloPe', 'Update your account password.'],
  '/payment': ['Payment | ZayloPe', 'Continue to your authorized payment flow.'],
  '/dashboard': ['Member Dashboard | ZayloPe', 'Your ZayloPe member workspace.'],
  '/affiliate': ['Affiliate Area | ZayloPe', 'Your private ZayloPe affiliate workspace.'],
  '/affiliate/dashboard': ['Affiliate Dashboard – ZayloPe', 'Your private ZayloPe affiliate dashboard.'],
};

export const PUBLIC_SITEMAP_PATHS = Object.freeze([
  '/',
  '/about',
  '/how-it-works',
  '/membership',
  '/privacy-policy',
]);

export const SEO_SHELLS = Object.freeze([
  { path: '/about', fileName: 'about.html' },
  { path: '/how-it-works', fileName: 'how-it-works.html' },
  { path: '/membership', fileName: 'membership.html' },
  { path: '/privacy-policy', fileName: 'privacy-policy.html' },
  { path: '/privacy', fileName: 'privacy.html' },
  { path: '/login', fileName: 'login.html' },
  { path: '/register', fileName: 'register.html' },
  { path: '/create-password', fileName: 'create-password.html' },
  { path: '/forgot-password', fileName: 'forgot-password.html' },
  { path: '/forgot-password/verify', fileName: 'forgot-password-verify.html' },
  { path: '/reset-password', fileName: 'reset-password.html' },
  { path: '/change-password', fileName: 'change-password.html' },
  { path: '/payment', fileName: 'payment.html' },
  { path: '/dashboard', fileName: 'dashboard.html' },
  { path: '/affiliate', fileName: 'affiliate.html' },
  { path: '/affiliate/dashboard', fileName: 'affiliate-dashboard.html' },
  { path: '/__not_found__', fileName: 'not-found.html' },
]);

export function getPageMetadata(pathname) {
  const path = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
  const page = publicPages[path];
  if (page) {
    const canonicalPath = page.canonicalPath || path;
    return {
      ...page,
      canonicalUrl: `${SITE_URL}${canonicalPath}`,
      indexable: true,
      robots: 'index, follow',
      socialImageUrl: SOCIAL_IMAGE_URL,
    };
  }

  const privatePage = privatePages[path];
  if (privatePage || path.startsWith('/affiliate/')) {
    const [title, description] = privatePage || ['Affiliate Area | ZayloPe', 'Your private ZayloPe affiliate workspace.'];
    return {
      title,
      description,
      canonicalUrl: `${SITE_URL}${path}`,
      indexable: false,
      robots: 'noindex, nofollow',
      socialImageUrl: null,
      breadcrumb: null,
    };
  }

  return {
    title: 'Page Not Found | ZayloPe',
    description: 'This ZayloPe page is unavailable.',
    canonicalUrl: null,
    indexable: false,
    robots: 'noindex, nofollow',
    socialImageUrl: null,
    breadcrumb: null,
  };
}

export function getStructuredData(page) {
  if (!page.indexable) return null;

  const organizationId = `${SITE_URL}/#organization`;
  const websiteId = `${SITE_URL}/#website`;
  const data = [
    {
      '@type': 'Organization',
      '@id': organizationId,
      name: 'ZayloPe',
      url: SITE_URL,
      logo: {
        '@type': 'ImageObject',
        url: `${SITE_URL}/brand-mark-512.png`,
        width: 512,
        height: 512,
      },
      email: 'support@zaylope.com',
      telephone: '+91 87546 49852',
    },
    {
      '@type': 'WebSite',
      '@id': websiteId,
      name: 'ZayloPe',
      url: SITE_URL,
      inLanguage: 'en-IN',
      publisher: { '@id': organizationId },
    },
  ];

  if (page.breadcrumb) {
    data.push({
      '@type': 'BreadcrumbList',
      '@id': `${page.canonicalUrl}#breadcrumb`,
      itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
        { '@type': 'ListItem', position: 2, name: page.breadcrumb, item: page.canonicalUrl },
      ],
    });
  }

  return { '@context': 'https://schema.org', '@graph': data };
}

function escapeHtml(value) {
  return String(value)
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;');
}

export function renderSeoHead(page) {
  const tags = [
    `<title id="seo-title">${escapeHtml(page.title)}</title>`,
    `<meta id="seo-description" name="description" content="${escapeHtml(page.description)}" />`,
    `<meta id="seo-robots" name="robots" content="${escapeHtml(page.robots)}" />`,
  ];

  if (page.canonicalUrl) {
    tags.push(`<link id="seo-canonical" rel="canonical" href="${escapeHtml(page.canonicalUrl)}" />`);
  }

  if (page.indexable) {
    tags.push(
      `<meta id="seo-og-title" property="og:title" content="${escapeHtml(page.title)}" />`,
      `<meta id="seo-og-description" property="og:description" content="${escapeHtml(page.description)}" />`,
      '<meta id="seo-og-type" property="og:type" content="website" />',
      `<meta id="seo-og-url" property="og:url" content="${escapeHtml(page.canonicalUrl)}" />`,
      `<meta id="seo-og-image" property="og:image" content="${escapeHtml(page.socialImageUrl)}" />`,
      '<meta id="seo-og-image-alt" property="og:image:alt" content="ZayloPe – Shop, Share &amp; Earn" />',
      '<meta id="seo-og-image-width" property="og:image:width" content="1200" />',
      '<meta id="seo-og-image-height" property="og:image:height" content="630" />',
      '<meta id="seo-og-locale" property="og:locale" content="en_IN" />',
      `<meta id="seo-twitter-card" name="twitter:card" content="summary_large_image" />`,
      `<meta id="seo-twitter-title" name="twitter:title" content="${escapeHtml(page.title)}" />`,
      `<meta id="seo-twitter-description" name="twitter:description" content="${escapeHtml(page.description)}" />`,
      `<meta id="seo-twitter-image" name="twitter:image" content="${escapeHtml(page.socialImageUrl)}" />`,
      '<meta id="seo-twitter-image-alt" name="twitter:image:alt" content="ZayloPe – Shop, Share &amp; Earn" />',
    );
  }

  const structuredData = getStructuredData(page);
  if (structuredData) {
    const json = JSON.stringify(structuredData).replaceAll('<', '\\u003c');
    tags.push(`<script id="zaylope-structured-data" type="application/ld+json">${json}</script>`);
  }

  return tags.join('\n    ');
}
