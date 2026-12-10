# Apps Script de les puntuacions

Aquesta carpeta és una còpia del codi de l'Apps Script del full «Puntuacions v3.1».
No s'hi han de guardar contrasenyes ni credencials: les credencials són secrets del repositori.

- **Apps Script · baixa el codi** (Actions, a mà): copia aquí el codi actual de Google.
- **Apps Script · puja i implementa** (automàtic en fusionar a `main`): puja el codi i
  actualitza la implementació existent, de manera que la URL de `puntuacions.js` no canvia.

Configuració del repositori (Settings → Secrets and variables → Actions):

| Tipus    | Nom             | Valor |
|----------|-----------------|-------|
| Secret   | `CLASPRC_JSON`  | El contingut del fitxer `~/.clasprc.json` després de fer `clasp login` |
| Variable | `SCRIPT_ID`     | Apps Script → Configuració del projecte → ID de l'script |
| Variable | `DEPLOYMENT_ID` | Apps Script → Implementa → Gestiona les implementacions → ID de la implementació |
