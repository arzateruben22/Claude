/* shop.js is a page's script and says "window.SHOP = ...". On the server there is no window,
   so this gives it one. It has to be imported before shop.js, in a file of its own: imports
   run in the order they are written, and before anything else in the file that has them. */

globalThis.window = globalThis.window || globalThis;
