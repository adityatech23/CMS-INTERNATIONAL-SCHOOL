import { useEffect } from 'react';
import { useSchoolData } from '../../context/SchoolDataContext';

interface SeoHeadProps {
  pageKey: string;
  defaultTitle: string;
  defaultDescription?: string;
}

export function SeoHead({ pageKey, defaultTitle, defaultDescription }: SeoHeadProps) {
  const { seoMetadata, settings } = useSchoolData();

  useEffect(() => {
    const entry = seoMetadata.find((item) => item.pageKey === pageKey);
    const title = entry?.seoTitle || `${defaultTitle} | ${settings.schoolName}`;
    const desc =
      entry?.metaDescription || defaultDescription || settings.description;
    const ogDesc = entry?.ogDescription || desc;
    const canonical =
      entry?.canonicalUrl || `${window.location.origin}${window.location.pathname}`;

    document.title = title;

    const setMeta = (attr: 'name' | 'property', key: string, content: string) => {
      let el = document.querySelector(`meta[${attr}="${key}"]`) as HTMLMetaElement | null;
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(attr, key);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    };

    setMeta('name', 'description', desc);
    setMeta('property', 'og:title', title);
    setMeta('property', 'og:description', ogDesc);
    setMeta('property', 'og:url', canonical);
    if (entry?.ogImage) {
      setMeta('property', 'og:image', entry.ogImage);
    }
    setMeta('name', 'twitter:title', title);
    setMeta('name', 'twitter:description', ogDesc);
    setMeta('name', 'robots', entry?.noIndex ? 'noindex, nofollow' : 'index, follow');

    let link = document.querySelector('link[rel="canonical"]') as HTMLLinkElement | null;
    if (!link) {
      link = document.createElement('link');
      link.rel = 'canonical';
      document.head.appendChild(link);
    }
    link.href = canonical;
  }, [pageKey, defaultTitle, defaultDescription, seoMetadata, settings]);

  return null;
}
