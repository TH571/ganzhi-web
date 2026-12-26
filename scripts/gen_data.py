import re, pathlib
root = pathlib.Path(__file__).resolve().parents[2] / "GanzhiCore/Sources/GanzhiCore/Data"
out = pathlib.Path(__file__).resolve().parents[1] / "src/core/data"
out.mkdir(parents=True, exist_ok=True)

def grab(src, name):
    m = re.search(r'static let ' + name + r'\s*:\s*\[[^\]]+\]\s*=\s*\[(.*?)\]', src, re.S)
    assert m, name
    return [int(x.strip(), 0) for x in m.group(1).split(',') if x.strip()]

st = (root / "SolarTermData.swift").read_text()
ti = grab(st, "termIndex"); mins = grab(st, "minutes")
assert len(ti) == len(mins), (len(ti), len(mins))
(out / "solarTermData.ts").write_text(
  "// 自动生成：数据源 sxtwl（寿星天文历），1900–2100。\n"
  f"export const TERM_INDEX: number[] = {ti}\n"
  f"export const TERM_MINUTES: number[] = {mins}\n"
  "export const TERM_FIRST_YEAR = 1900\nexport const TERM_LAST_YEAR = 2100\n"
)
lu = (root / "LunarData.swift").read_text()
ny = grab(lu, "newYearOrdinal"); leap = grab(lu, "leapMonth"); bits = grab(lu, "monthBits")
assert len(ny) == len(leap) == len(bits) == 201, (len(ny), len(leap), len(bits))
(out / "lunarData.ts").write_text(
  "// 自动生成：数据源 sxtwl（寿星天文历），1900–2100。\n"
  f"export const LUNAR_NEW_YEAR_ORDINAL: number[] = {ny}\n"
  f"export const LUNAR_LEAP_MONTH: number[] = {leap}\n"
  f"export const LUNAR_MONTH_BITS: number[] = {bits}\n"
  "export const LUNAR_FIRST_YEAR = 1900\nexport const LUNAR_LAST_YEAR = 2100\n"
)
print("ok", len(ti), len(ny))
