import { PrismaClient } from '@prisma/client'
import { invalidateCachedQueries } from './cache'

const WRITE_ACTIONS = new Set([
  'create',
  'createMany',
  'createManyAndReturn',
  'update',
  'updateMany',
  'updateManyAndReturn',
  'upsert',
  'delete',
  'deleteMany',
])

/**
 * Supabase's transaction pooler is used through PgBouncer. The default Prisma
 * pool of one connection makes every parallel query wait in line (which is
 * especially painful on a remote database). Add sane defaults when the URL
 * does not specify them.
 */
function buildDatasourceUrl() {
  const rawUrl = process.env.DATABASE_URL
  if (!rawUrl) return undefined

  try {
    const url = new URL(rawUrl)
    const configuredLimit = Number(url.searchParams.get('connection_limit'))

    // Supabase templates ship with connection_limit=1, which forces every
    // query to wait for the single connection. Raise it so independent
    // queries can actually run in parallel.
    if (!Number.isFinite(configuredLimit) || configuredLimit < 5) {
      url.searchParams.set('connection_limit', '5')
    }

    // Supabase's transaction pooler + Prisma's `pgbouncer=true` mode adds
    // ~4 extra network round-trips to every query (~570ms here). Session
    // mode keeps prepared statements alive and answers a simple query in
    // ~140ms, the same as the direct connection.
    if (url.hostname.endsWith('.pooler.supabase.com')) {
      url.searchParams.delete('pgbouncer')
      url.port = '5432'
    }
    if (!url.searchParams.has('pool_timeout')) {
      url.searchParams.set('pool_timeout', '20')
    }
    if (!url.searchParams.has('connect_timeout')) {
      url.searchParams.set('connect_timeout', '10')
    }

    return url.toString()
  } catch {
    return rawUrl
  }
}

const prismaClientSingleton = () => {
  return new PrismaClient({
    datasources: { db: { url: buildDatasourceUrl() } },
    log: process.env.NODE_ENV === 'development' ? ['warn', 'error'] : ['error'],
  }).$extends({
    query: {
      $allModels: {
        // Keep the read cache honest for every write, including ones made
        // through API routes that forget to revalidate explicitly.
        async $allOperations({ args, query, operation }) {
          const result = await query(args)
          if (WRITE_ACTIONS.has(operation)) {
            invalidateCachedQueries()
          }
          return result
        },
      },
    },
  })
}

declare global {
  var prisma: undefined | ReturnType<typeof prismaClientSingleton>
}

const prisma = globalThis.prisma ?? prismaClientSingleton()

globalThis.prisma = prisma

export default prisma
