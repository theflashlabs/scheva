export class CodeEmitter {
  private lines: string[] = [];
  private indent = 0;
  private varCounter = 0;
  private refs: Map<string, unknown> = new Map();

  /** Emit a line of code at the current indent level */
  emit(line: string): void {
    this.lines.push('  '.repeat(this.indent) + line);
  }

  /** Emit an indented block: header { ... } */
  block(header: string, fn: () => void): void {
    this.emit(header + ' {');
    this.indent++;
    fn();
    this.indent--;
    this.emit('}');
  }

  /** Generate a unique variable name with a descriptive prefix */
  unique(prefix: string): string {
    return `${prefix}_${this.varCounter++}`;
  }

  /**
   * Register a runtime reference (closure, regex, helper function, etc.)
   * that will be passed into the generated function as a parameter.
   * Returns the variable name to use in generated code.
   */
  ref(name: string, value: unknown): string {
    const key = this.unique(name);
    this.refs.set(key, value);
    return key;
  }

  /** Get all registered runtime references */
  getRefs(): Map<string, unknown> {
    return this.refs;
  }

  /** Get the generated function body as a string */
  toString(): string {
    return this.lines.join('\n');
  }
}
