export type HealthResponse = {
  success: true
  data: {
    status: 'ok'
    service: string
    timestamp: string
    uptimeSeconds: number
  }
}
