# three.js recortado

`js/three-odre-r170.min.js` é o three.js r170 só com as peças que a arara usa (≈127 KB com gzip, contra ≈265 KB do arquivo inteiro que vinha do jsDelivr). Fica no próprio site, então não depende de CDN de terceiro e é cacheado por 1 ano.

Se o script da arara passar a usar outra coisa do `THREE.` (ex.: `THREE.BoxGeometry`), acrescente o nome em `entry.js` e gere de novo:

```sh
cd tools/three
npm i three@0.170.0 esbuild
npx esbuild entry.js --bundle --minify --format=esm --legal-comments=eof --outfile=../../js/three-odre-r170.min.js
```

Ao trocar a versão do three, mude também o nome do arquivo (ex.: `-r171`) e o `import` no `index.html`, porque o arquivo é servido com cache "imutável".
