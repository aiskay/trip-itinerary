/** Google Maps search URL (official Maps URLs API). Opens the app on phones. */
export function mapUrl(query: string) {
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(query)}`;
}
