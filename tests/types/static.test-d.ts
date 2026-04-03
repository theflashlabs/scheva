import { expectTypeOf } from 'expect-type';
import type { Static } from '../../src/types/static.js';

expectTypeOf<Static<{ readonly type: 'string' }>>().toEqualTypeOf<string>();
expectTypeOf<Static<{ readonly type: 'number' }>>().toEqualTypeOf<number>();
expectTypeOf<Static<{ readonly type: 'integer' }>>().toEqualTypeOf<number>();
expectTypeOf<Static<{ readonly type: 'boolean' }>>().toEqualTypeOf<boolean>();
expectTypeOf<Static<{ readonly type: 'null' }>>().toEqualTypeOf<null>();

expectTypeOf<Static<{ readonly type: readonly ['string', 'null'] }>>().toEqualTypeOf<string | null>();

expectTypeOf<Static<true>>().toEqualTypeOf<unknown>();
expectTypeOf<Static<false>>().toEqualTypeOf<never>();

expectTypeOf<Static<{ readonly enum: readonly ['a', 'b', 1] }>>().toEqualTypeOf<'a' | 'b' | 1>();

expectTypeOf<Static<{ readonly const: 'fixed' }>>().toEqualTypeOf<'fixed'>();

expectTypeOf<Static<{ readonly type: 'array'; readonly items: { readonly type: 'string' } }>>().toEqualTypeOf<string[]>();

expectTypeOf<Static<{
  readonly type: 'array';
  readonly prefixItems: readonly [{ readonly type: 'string' }, { readonly type: 'number' }];
}>>().toEqualTypeOf<[string, number]>();

expectTypeOf<Static<{
  readonly type: 'object';
  readonly properties: {
    readonly name: { readonly type: 'string' };
    readonly age: { readonly type: 'number' };
  };
  readonly required: readonly ['name'];
}>>().toEqualTypeOf<{ name: string; age?: number }>();

expectTypeOf<Static<{
  readonly type: 'object';
  readonly properties: { readonly name: { readonly type: 'string' } };
  readonly required: readonly ['name'];
  readonly additionalProperties: false;
}>>().toEqualTypeOf<{ name: string }>();

expectTypeOf<Static<{
  readonly allOf: readonly [
    { readonly type: 'object'; readonly properties: { readonly a: { readonly type: 'string' } }; readonly required: readonly ['a'] },
    { readonly type: 'object'; readonly properties: { readonly b: { readonly type: 'number' } }; readonly required: readonly ['b'] },
  ];
}>>().toEqualTypeOf<{ a: string } & { b: number }>();

expectTypeOf<Static<{
  readonly oneOf: readonly [{ readonly type: 'string' }, { readonly type: 'number' }];
}>>().toEqualTypeOf<string | number>();
