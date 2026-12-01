import { useEffect } from 'react';
import { useLocation } from 'react-router-dom';
import { getPageMetadata, getStructuredData } from './metadata';

function setMeta(id, attribute, name, content) {
  let element = document.getElementById(id);
  if (content == null) {
    element?.remove();
    return;
  }
  if (!element) {
    element = document.createElement('meta');
    element.id = id;
    document.head.appendChild(element);
  }
  element.setAttribute(attribute, name);
  element.setAttribute('content', content);
}

export default function SEOHead() {
  const { pathname } = useLocation();

  useEffect(() => {
    const page = getPageMetadata(pathname);
    let title = document.getElementById('seo-title');
    if (!title) {
      title = document.createElement('title');
      title.id = 'seo-title';
      document.head.appendChild(title);
    }
    title.textContent = page.title;

    setMeta('seo-description', 'name', 'description', page.description);
    setMeta('seo-robots', 'name', 'robots', page.robots);

    let canonical = document.getElementById('seo-canonical');
    if (page.canonicalUrl) {
      if (!canonical) {
        canonical = document.createElement('link');
        canonical.id = 'seo-canonical';
        canonical.rel = 'canonical';
        document.head.appendChild(canonical);
      }
      canonical.href = page.canonicalUrl;
    } else {
      canonical?.remove();
    }

    const openGraph = [
      ['seo-og-title', 'property', 'og:title', page.indexable ? page.title : null],
      ['seo-og-description', 'property', 'og:description', page.indexable ? page.description : null],
      ['seo-og-type', 'property', 'og:type', page.indexable ? 'website' : null],
      ['seo-og-url', 'property', 'og:url', page.indexable ? page.canonicalUrl : null],
      ['seo-og-image', 'property', 'og:image', page.socialImageUrl],
      ['seo-og-image-alt', 'property', 'og:image:alt', page.indexable ? 'ZayloPe – Shop, Share & Earn' : null],
      ['seo-og-image-width', 'property', 'og:image:width', page.indexable ? '1200' : null],
      ['seo-og-image-height', 'property', 'og:image:height', page.indexable ? '630' : null],
      ['seo-og-locale', 'property', 'og:locale', page.indexable ? 'en_IN' : null],
      ['seo-twitter-card', 'name', 'twitter:card', page.indexable ? 'summary_large_image' : null],
      ['seo-twitter-title', 'name', 'twitter:title', page.indexable ? page.title : null],
      ['seo-twitter-description', 'name', 'twitter:description', page.indexable ? page.description : null],
      ['seo-twitter-image', 'name', 'twitter:image', page.socialImageUrl],
      ['seo-twitter-image-alt', 'name', 'twitter:image:alt', page.indexable ? 'ZayloPe – Shop, Share & Earn' : null],
    ];
    for (const [id, attribute, name, content] of openGraph) {
      setMeta(id, attribute, name, content);
    }

    let structuredData = document.getElementById('zaylope-structured-data');
    const data = getStructuredData(page);
    if (data) {
      if (!structuredData) {
        structuredData = document.createElement('script');
        structuredData.id = 'zaylope-structured-data';
        structuredData.type = 'application/ld+json';
        document.head.appendChild(structuredData);
      }
      structuredData.textContent = JSON.stringify(data);
    } else {
      structuredData?.remove();
    }
  }, [pathname]);

  return null;
}
