import taxonomy from '@taxonomy';

export const TAXONOMY = taxonomy;

const labelMaps = {};
for (const [facet, items] of Object.entries(taxonomy.facets)) {
  labelMaps[facet] = Object.fromEntries(items.map((item) => [item.slug, item.label]));
}
for (const [enumName, items] of Object.entries(taxonomy.enums)) {
  if (Array.isArray(items) && items.length > 0 && typeof items[0] === 'object') {
    labelMaps[enumName] = Object.fromEntries(items.map((item) => [item.slug, item.label]));
  }
}

export function getLabel(group, slug) {
  return labelMaps[group]?.[slug] ?? slug;
}

export function splitSlugs(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value !== 'string' || !value.trim()) return [];
  return value
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

export function splitPipe(value) {
  if (Array.isArray(value)) return value.filter(Boolean);
  if (typeof value !== 'string' || !value.trim()) return [];
  return value
    .split(/\s*\|\s*/)
    .map((s) => s.trim())
    .filter(Boolean);
}
