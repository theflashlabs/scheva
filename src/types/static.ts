export type Static<S> =
  S extends true ? unknown :
  S extends false ? never :
  S extends { readonly const: infer C } ? C :
  S extends { readonly enum: readonly (infer E)[] } ? E :
  S extends { readonly type: infer T } ? ResolveType<S, T> :
  S extends { readonly allOf: readonly [...infer Schemas] } ? UnionToIntersection<{ [K in keyof Schemas]: Static<Schemas[K]> }[number]> :
  S extends { readonly oneOf: readonly [...infer Schemas] } ? { [K in keyof Schemas]: Static<Schemas[K]> }[number] :
  S extends { readonly anyOf: readonly [...infer Schemas] } ? { [K in keyof Schemas]: Static<Schemas[K]> }[number] :
  unknown;

type ResolveType<S, T> =
  T extends 'string' ? string :
  T extends 'number' ? number :
  T extends 'integer' ? number :
  T extends 'boolean' ? boolean :
  T extends 'null' ? null :
  T extends 'array' ? ResolveArray<S> :
  T extends 'object' ? ResolveObject<S> :
  T extends readonly [infer First, ...infer Rest] ?
    ResolveType<S, First> | (Rest extends readonly [] ? never : ResolveTypeUnion<S, Rest>) :
  unknown;

type ResolveTypeUnion<S, Types> =
  Types extends readonly [infer T, ...infer Rest] ?
    ResolveType<S, T> | (Rest extends readonly [] ? never : ResolveTypeUnion<S, Rest>) :
  never;

type ResolveArray<S> =
  S extends { readonly prefixItems: readonly [...infer Items] }
    ? { [K in keyof Items]: Static<Items[K]> }
    : S extends { readonly items: infer I } ? Static<I>[] : unknown[];

type ResolveObject<S> =
  S extends { readonly properties: infer P; readonly required: readonly (infer R)[] }
    ? (S extends { readonly additionalProperties: false }
        ? BuildObject<P, R & string>
        : S extends { readonly additionalProperties: infer AP }
          ? BuildObject<P, R & string> & { [key: string]: Static<AP> }
          : BuildObject<P, R & string>)
    : S extends { readonly properties: infer P }
      ? (S extends { readonly additionalProperties: false }
          ? BuildObjectAllOptional<P>
          : S extends { readonly additionalProperties: infer AP }
            ? BuildObjectAllOptional<P> & { [key: string]: Static<AP> }
            : BuildObjectAllOptional<P>)
      : S extends { readonly additionalProperties: infer AP }
        ? { [key: string]: Static<AP> }
        : Record<string, unknown>;

type BuildObject<P, R extends string> = {
  [K in keyof P as K extends R ? K : never]-?: Static<P[K]>;
} & {
  [K in keyof P as K extends R ? never : K]+?: Static<P[K]>;
};

type BuildObjectAllOptional<P> = {
  [K in keyof P]+?: Static<P[K]>;
};

type UnionToIntersection<U> = (U extends any ? (k: U) => void : never) extends (k: infer I) => void ? I : never;
