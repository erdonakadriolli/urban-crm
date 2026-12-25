import { useCallback, useEffect, useState } from 'react'
import { dashboardApi } from '../services/api'

const EMPTY_OPTIONS = {
  business_sizes: [],
  business_statuses: [],
  contact_types: [],
  lead_sources: [],
  lead_statuses: [],
  lead_priorities: [],
  activity_types: [],
  activity_statuses: [],
  user_roles: [],
  municipalities: [],
  sectors: [],
}

export default function useMetaOptions() {
  const [options, setOptions] = useState(EMPTY_OPTIONS)
  const [loading, setLoading] = useState(true)

  const refresh = useCallback(async () => {
    try {
      const data = await dashboardApi.getMetaOptions()
      setOptions(data)
    } catch {
      // Keep previous options on transient failure
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    let active = true
    dashboardApi
      .getMetaOptions()
      .then((data) => {
        if (active) setOptions(data)
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [])

  return { options, loading, refresh }
}
