---
sidebar_position: 2
toc_min_heading_level: 3
toc_max_heading_level: 3
---

# Code blocks

## Titles and languages

### With a title

```js title="src/main.js"
import { mount } from '@acme/widgets';

mount(document.getElementById('app'));
```

### Without a language

```
plain text block
```

## Highlighting

### Line ranges

```ts {1,3-4}
const a = 1;
const b = 2;
const c = a + b;
console.log(c);
```

### Magic comments

```jsx
function Badge({ label }) {
  // highlight-next-line
  return <span className="badge">{label}</span>;
}
```

### Line numbers

```python showLineNumbers
def total(values):
    return sum(values)
```

```python showLineNumbers=10
def mean(values):
    return total(values) / len(values)
```

## Long fences

````md title="nested-fence.md"
```bash
echo "a fence inside a fence"
```
````

## Inline code

Use `acme build --out dist` to build, and `` `backticks` `` to show backticks.
