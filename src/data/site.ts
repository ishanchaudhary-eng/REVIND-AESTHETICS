export const SITE = {
  url: 'https://revindaesthetics.com',
  name: 'REVIND Aesthetics',
  locale: 'en-IN',
  phone: '+917696229939',
  phoneDisplay: '+91 76962 29939',
  address: {
    streetAddress: 'SCO 26, First Floor, Pocket C, Sector 89',
    addressLocality: 'Mohali',
    addressRegion: 'Punjab',
    addressCountry: 'IN',
  },
  doctor: { name: 'Dr. Navdeep Sandhu' },
  defaultOgImage: '/images/consultation-cover.webp',
} as const;

/** Absolute URL for a site path such as `/blog/` or `/images/x.webp`. */
export const absUrl = (path: string) => new URL(path, SITE.url).href;
