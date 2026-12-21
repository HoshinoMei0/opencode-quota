export function stripTrailingCommas(input: string): string {
  let output = ""
  let inString = false
  let quote = ""
  let escaped = false
  let index = 0
  while (index < input.length) {
    const char = input[index]!
    if (inString) {
      output += char
      if (escaped) escaped = false
      else if (char === "\\") escaped = true
      else if (char === quote) inString = false
    } else if (char === '"' || char === "'") {
      inString = true
      quote = char
      output += char
    } else if (char === ",") {
      let lookahead = index + 1
      while (lookahead < input.length && /\s/u.test(input[lookahead]!)) lookahead += 1
      if (input[lookahead] === "}" || input[lookahead] === "]") {
        index += 1
        continue
      }
      output += char
    } else {
      output += char
    }
    index += 1
  }
  return output
}

export function stripJsonComments(input: string): string {
  let output = ""
  let inString = false
  let quote = ""
  let escaped = false
  let index = 0
  while (index < input.length) {
    const char = input[index]!
    const next = input[index + 1]
    if (inString) {
      output += char
      if (escaped) escaped = false
      else if (char === "\\") escaped = true
      else if (char === quote) inString = false
    } else if (char === '"' || char === "'") {
      inString = true
      quote = char
      output += char
    } else if (char === "/" && next === "/") {
      while (index < input.length && input[index] !== "\n") index += 1
      output += "\n"
      continue
    } else if (char === "/" && next === "*") {
      index += 2
      while (index < input.length && !(input[index] === "*" && input[index + 1] === "/")) index += 1
      index += 2
      continue
    } else {
      output += char
    }
    index += 1
  }
  return stripTrailingCommas(output)
}

export function parseJsonc(text: string): any {
  return JSON.parse(stripJsonComments(text.replace(/^\uFEFF/u, "")))
}
