# docs

Academic deliverables for the case (Spanish).

- `report/contenido.md` — report source in Markdown, one section per activity of the case statement.
- `report/portada.json` — data for the official CESUMA cover.
- `report/figures/` — PNG diagrams referenced from the report as «Figura N».
- `plan/plan-caso-mis208.html` — case plan and final-sweep checklist.

Build the Word report (from the `Cesuma` folder, using the `caso-practico-cesuma` skill):

```bash
python3 .claude/skills/caso-practico-cesuma/scripts/verificar_apa.py case-study-208/docs/report/contenido.md
python3 .claude/skills/caso-practico-cesuma/scripts/build_docx.py --contenido case-study-208/docs/report/contenido.md --datos case-study-208/docs/report/portada.json --salida case-study-208/docs/output/Caso_Practico_MIS208.docx
```
