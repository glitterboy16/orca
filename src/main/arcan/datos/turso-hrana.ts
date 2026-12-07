import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'

const HranaValor = lazyZodSchema(() =>
  z.discriminatedUnion('type', [
    z.object({ type: z.literal('null') }),
    z.object({ type: z.literal('integer'), value: z.string() }),
    z.object({ type: z.literal('float'), value: z.number() }),
    z.object({ type: z.literal('text'), value: z.string() }),
    z.object({ type: z.literal('blob'), base64: z.string() })
  ])
)

const HranaError = lazyZodSchema(() =>
  z.object({ message: z.string(), code: z.string().nullish() })
)

const HranaRespuesta = lazyZodSchema(() =>
  z.discriminatedUnion('type', [
    z.object({
      type: z.literal('ok'),
      response: z.discriminatedUnion('type', [
        z.object({
          type: z.literal('execute'),
          result: z.object({
            cols: z.array(z.object({ name: z.string().nullable() })),
            rows: z.array(z.array(HranaValor))
          })
        }),
        z.object({
          type: z.literal('batch'),
          result: z.object({
            step_results: z.array(z.unknown()),
            step_errors: z.array(HranaError.nullable())
          })
        }),
        z.object({ type: z.literal('close') })
      ])
    }),
    z.object({ type: z.literal('error'), error: HranaError })
  ])
)

/** Turso's reply to `/v2/pipeline`, parsed at the network boundary. */
export const HranaPipeline = lazyZodSchema(() => z.object({ results: z.array(HranaRespuesta) }))

export type HranaValor = z.infer<typeof HranaValor>
export type HranaRespuesta = z.infer<typeof HranaRespuesta>
