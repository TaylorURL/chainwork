// What is missing from a business's map listing, read from columns the map sweep already stores.
// Faults are reported worst first; a closed listing or one with no review count is never a lead.

import { CLOSED_FOR_GOOD, CLOSED_FOR_NOW } from '../../utils/prospects/YouthUtility.js'

/** Photographs below which a listing reads as having none worth showing. */
export const PHOTOS_EXPECTED = 3

/** Reviews below which a listing reads as having nothing to show. */
export const REVIEWS_EXPECTED = 5

/** The faults, worst first, which is the order they are reported in. */
export const LISTING_FAULTS = Object.freeze(['marked-closed', 'no-site', 'no-photos', 'no-reviews'])

// Closed statuses come from the shared lists, which hold both spellings Google has used
// for a permanent closure.
const shutForGood = status => CLOSED_FOR_GOOD.includes(status)
const shutForNow = status => CLOSED_FOR_NOW.includes(status)

const photosOn = row => {
  const held = row?.place_photos
  if (Array.isArray(held)) return held.length
  if (Array.isArray(held?.photos)) return held.photos.length
  return null
}

/** What is wrong with one listing (`{ fault, says }`), or null. */
export function listingFaultOf(row) {
  const status = String(row?.business_status ?? '').toUpperCase()
  if (shutForGood(status)) return null
  if (shutForNow(status)) {
    return {
      fault: 'marked-closed',
      says: 'the Google listing says the business is temporarily closed',
    }
  }

  if (!row?.website) {
    return { fault: 'no-site', says: 'the Google listing has no website on it' }
  }

  const photos = photosOn(row)
  if (photos !== null && photos < PHOTOS_EXPECTED) {
    return {
      fault: 'no-photos',
      says:
        photos === 0
          ? 'the Google listing has no photographs on it'
          : `the Google listing has ${photos} ${photos === 1 ? 'photograph' : 'photographs'} on it`,
    }
  }

  const reviews = row?.rating_count
  // A row with no review count hasn't been read, which isn't the same as having no reviews.
  if (Number.isInteger(reviews) && reviews < REVIEWS_EXPECTED) {
    return {
      fault: 'no-reviews',
      says:
        reviews === 0
          ? 'the Google listing has no reviews on it'
          : `the Google listing has ${reviews} ${reviews === 1 ? 'review' : 'reviews'} on it`,
    }
  }

  return null
}

/** The source that files the listings with something missing. `rows` returns the listings. */
export function listingSource({ id = 'listing', source = 'listing', rows }) {
  if (typeof rows !== 'function') {
    throw new TypeError('listingSource needs `rows`, which answers the listings to read')
  }
  return {
    id,
    async find(context = {}) {
      const now = context.now instanceof Date ? context.now : new Date()
      const found = []
      for (const row of (await rows(context)) ?? []) {
        const fault = listingFaultOf(row)
        if (!fault) continue
        found.push({
          source,
          ref: String(row.id ?? row.place_id ?? ''),
          payload: { ...fault, checked_at: now.toISOString() },
        })
      }
      return found.filter(one => one.ref)
    },
  }
}
