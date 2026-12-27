import { readFileSync, statSync } from 'node:fs'
import { Reader, type CityResponse } from 'mmdb-lib'

export interface Place {
  country: string
  city: string
}

// Looks addresses up in a local DB-IP database, so none are sent anywhere.
export function locator(path: string) {
  let reader: Reader<CityResponse> | undefined
  let loaded = 0
  return (ip: string): Place | undefined => {
    const modified = statSync(path, { throwIfNoEntry: false })?.mtimeMs
    if (!modified) return
    if (modified !== loaded) {
      reader = new Reader<CityResponse>(readFileSync(path))
      loaded = modified
    }
    const found = reader!.get(ip)
    if (!found?.country) return
    return { country: found.country.iso_code, city: found.city?.names.en ?? '' }
  }
}
