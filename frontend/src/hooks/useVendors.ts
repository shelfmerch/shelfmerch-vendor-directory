import { useEffect, useRef, useState } from 'react'
import { ApiError } from '@/services/api'
import {
  getVendor,
  listCategories,
  listVendors,
  vendorFilterOptions,
} from '@/services/vendors'
import type { Vendor, VendorFilterOptions, VendorList, VendorListQuery } from '@/types/vendor'

type Category = { id: string; name: string; isActive?: boolean }

const messageFrom = (error: unknown, fallback: string): string =>
  error instanceof ApiError ? error.message : fallback

export function useVendors(query: VendorListQuery) {
  const key = JSON.stringify(query)
  const queryRef = useRef(query)
  const [reloadKey, setReloadKey] = useState(0)
  const [state, setState] = useState<{ key: string; data?: VendorList; error?: string }>()

  useEffect(() => {
    queryRef.current = query
  }, [query])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    listVendors(queryRef.current, controller.signal)
      .then((data) => {
        if (active) {
          setState({ key, data })
        }
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) {
          return
        }

        setState({ key, error: messageFrom(error, 'Unable to load suppliers.') })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [key, reloadKey])

  const current = state?.key === key ? state : undefined

  return {
    vendors: current?.data,
    loading: !current,
    error: current?.error ?? null,
    reload: () => setReloadKey((value) => value + 1),
  }
}

export function useVendor(id: string | null) {
  const [reloadKey, setReloadKey] = useState(0)
  const [state, setState] = useState<{ id: string; data?: Vendor; error?: string }>()

  useEffect(() => {
    if (!id) {
      return
    }

    const controller = new AbortController()
    let active = true

    getVendor(id, controller.signal)
      .then((body) => {
        if (active) {
          setState({ id, data: body.data })
        }
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) {
          return
        }

        setState({ id, error: messageFrom(error, 'Unable to load this supplier.') })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [id, reloadKey])

  if (!id) {
    return { vendor: undefined, loading: false, error: null, reload: () => undefined }
  }

  const current = state?.id === id ? state : undefined

  return {
    vendor: current?.data,
    loading: !current,
    error: current?.error ?? null,
    reload: () => setReloadKey((value) => value + 1),
  }
}

export function useVendorFilters(
  query: Pick<VendorListQuery, 'status' | 'categoryId' | 'country' | 'state'>,
) {
  const key = JSON.stringify(query)
  const queryRef = useRef(query)
  const [state, setState] = useState<{ key: string; data?: VendorFilterOptions; error?: string }>()

  useEffect(() => {
    queryRef.current = query
  }, [query])

  useEffect(() => {
    const controller = new AbortController()
    let active = true

    vendorFilterOptions(queryRef.current, controller.signal)
      .then((body) => {
        if (active) {
          setState({ key, data: body.data })
        }
      })
      .catch((error: unknown) => {
        if (!active || controller.signal.aborted) {
          return
        }

        setState({ key, error: messageFrom(error, 'Unable to load filters.') })
      })

    return () => {
      active = false
      controller.abort()
    }
  }, [key])

  const current = state?.key === key ? state : undefined

  return {
    options: current?.data,
    loading: !current,
    error: current?.error ?? null,
  }
}

export function useCategories() {
  const [result, setResult] = useState<{ value?: { data: Category[] }; failed?: boolean }>()

  useEffect(() => {
    const controller = new AbortController()
    listCategories(controller.signal)
      .then((value) => {
        if (!controller.signal.aborted) {
          setResult({ value })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult({ failed: true })
        }
      })

    return () => controller.abort()
  }, [])

  return result
}
