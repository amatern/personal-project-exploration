# Asterisk

A puzzle game of historical linguistics. Three invented languages descend from one unwritten ancestor. You reconstruct its words, catch the borrowed one and work out where its speakers lived.

## Play

Open `index.html` in a browser. There is no build step. The only outside dependency is a Google Fonts stylesheet.

## Files

| File | What it is |
|---|---|
| `engine.js` | Puzzle generator, sound-law notation and the solver that runs laws backwards |
| `app.js`, `index.html`, `style.css` | The page |
| `test.js` | Engine tests, including the solver against brute force |
| `fair.js` | Measures how often two sister languages blur the same distinction |
| `ui-test.js` | Plays a whole puzzle in a headless browser (needs Playwright) |
| `peek.js` | Prints a puzzle with its answers: `node peek.js <family> <level 1-3>` |

## Test

Run from this folder:

```sh
node test.js
node fair.js
node ui-test.js /path/for/screenshots
```
