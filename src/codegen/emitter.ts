export class CodeEmitter {
  private lines: string[] = [];
  private indent = 0;

  emit(line: string): void {
    this.lines.push('  '.repeat(this.indent) + line);
  }

  block(header: string, fn: () => void): void {
    this.emit(header + ' {');
    this.indent++;
    fn();
    this.indent--;
    this.emit('}');
  }

  toString(): string {
    return this.lines.join('\n');
  }
}
