// Light or dark. The site follows the computer or phone until someone presses the button in the menu, and follows it
// again once their choice matches it. The script runs in <head>, so the page never flashes the wrong theme.
export const THEME_KEY = "theme";

export const themeScript = `(function(){var m=matchMedia("(prefers-color-scheme: dark)");function set(){var t=null;try{t=localStorage.getItem("${THEME_KEY}")}catch(e){}document.documentElement.classList.toggle("dark",t?t==="dark":m.matches)}set();m.addEventListener("change",set)})()`;
