interface OpenApiSpec {
  paths?: Record<string, unknown>;
  [key: string]: unknown;
}

declare function stripBasePath(spec: OpenApiSpec): OpenApiSpec;

export = stripBasePath;
