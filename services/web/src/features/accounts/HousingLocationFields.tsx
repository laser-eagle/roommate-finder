import { useCallback, useRef } from 'react'
import { LocationInput } from '../locations/LocationInput'
import { findCities, findNeighborhoods, fold, neighborhoodToken, resolveCity } from '../locations/catalog'
import type { HousingPreferences } from './accounts.mock'

async function citySuggestions(text: string) {
  return { options: await findCities(text), empty: text.trim() ? 'No matching cities. You can enter your own.' : 'Type a city or town.' }
}

export function HousingLocationFields({ value, onChange }: {
  value: HousingPreferences
  onChange: (next: HousingPreferences) => void
}) {
  const { cityId, location } = value
  const originalLocation = useRef(location)
  const neighborhoods = useCallback(async (text: string, caret: number) => {
    const id = cityId ?? await resolveCity(location)
    if (!id) return { options: [], empty: 'Choose a suggested city to see its neighborhoods, or enter your own.' }
    const token = neighborhoodToken(text, caret)
    const matches = await findNeighborhoods(id, token.query, token.excluded)
    return { options: matches.filter(match => token.replace(match.label).value.length <= 160),
      empty: 'No matching neighborhoods. You can enter your own.' }
  }, [cityId, location])

  return <>
    <LocationInput label="Search location" required maxLength={256} value={location} lookup={citySuggestions}
      onFocus={() => { originalLocation.current = location }}
      onChange={location => onChange({ ...value, location, cityId: undefined })}
      onPick={city => {
        const sameCity = cityId === city.id || fold(originalLocation.current) === fold(city.label)
        onChange({ ...value, location: city.label, cityId: city.id, neighborhoods: sameCity ? value.neighborhoods : '' })
        originalLocation.current = city.label
        return undefined
      }} />
    <LocationInput label="Preferred neighborhoods" maxLength={160} value={value.neighborhoods} lookup={neighborhoods}
      hint={<>Separate neighborhoods with commas. Leave blank to search the whole city.{' '}
        <a href="/locations/sources.html" target="_blank" rel="noreferrer">Map data and credits</a></>}
      onChange={neighborhoods => onChange({ ...value, neighborhoods })}
      onPick={(option, caret) => {
        const next = neighborhoodToken(value.neighborhoods, caret).replace(option.label)
        onChange({ ...value, neighborhoods: next.value })
        return next.caret
      }} />
  </>
}
