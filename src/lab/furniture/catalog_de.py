"""Products for furniture built in Germany: Baumarkt sheet sizes, German makers, euro prices.

Prices are incl. VAT and marked with how sure they are (see model.Product). Re-check every
"listed" price before buying: Baumarkt prices change and vary by store. Last looked up 2026-12-13.
"""

from .model import FlatBar, Product, Sheet

D = "2026-12-13"

# ---------------------------------------------------------------- sheets
DREISCHICHT_FICHTE_19_TOOM = Product(
    key="3s-fichte-19-toom",
    name="3-Schichtplatte Fichte, unbehandelt",
    brand="toom (store brand varies)",
    spec="19 x 1250 x 2500 mm, grade B/C, face grain along 2500",
    unit="sheet", price=171.84, price_status="listed", price_date=D,
    supplier="toom Baumarkt",
    url="https://toom.de/c/bauen-renovieren/holz/sperrholz-tischlerplatten",
    notes="Listed at 54.99 EUR/m2 x 3.125 m2. The listing didn't name the species: check it's Fichte "
          "(spruce) and the grade on the label. Hornbach lists the same board at 129.00 EUR.",
)

DREISCHICHT_FICHTE_19_HORNBACH = Product(
    key="3s-fichte-19-hornbach",
    name="Fichte 3-Schichtplatte B/C",
    brand="Hornbach",
    spec="19 x 1250 x 2500 mm, B/C, art. 5033883",
    unit="sheet", price=129.00, price_status="listed", price_date=D,
    supplier="Hornbach",
    url="https://www.hornbach.de/conf/fichte-3-schichtplatte-b-c-2500-x-1250-x-19-mm-zuschnitt-online-reservierbar/5033883/",
    notes="Cheaper alternative; Hornbach also cuts to size (Zuschnitt).",
)

# Three-layer spruce panel (SWP/3, EN 13353), bending along the face grain. E is a typical maker's
# mean value; k_def taken as for plywood (EN 1995 has no SWP row), service class 1 (heated room).
DREISCHICHT_FICHTE_19 = Sheet(DREISCHICHT_FICHTE_19_TOOM, length=2500, width=1250, thickness=19,
                              e_modulus=9500, k_def=0.8, density=470)

# ---------------------------------------------------------------- brackets
FLAT_BAR_30x10 = FlatBar(width=30, thickness=10)

BRACKET_L_30x10 = Product(
    key="bracket-l-30x10",
    name="L-bracket from flat steel, made to order",
    brand="local Schlosserei or online maker (e.g. steeldesign24, expresszuschnitt)",
    spec="flat bar 30 x 10 mm S235, arm 200, upstand 135 (outside), bent on the flat, "
         "black powder-coated; arm: 2 holes 4.5 mm; upstand: 1 hole 10.5 mm at 95 from the arm's underside",
    unit="piece", price=22.00, price_status="quote needed", price_date=D,
    supplier="to choose",
    url="https://www.steeldesign24.de/products/regalwinkel-aus-metall-nach-mass-stabile-regalhalterung-fur-wandboards",
    notes="Ready-made slim brackets are too weak here: 40 x 5 flat bar is rated about 12 kg per pair at 200 mm "
          "(steeldesign24), 30 x 5 about 15 kg per bracket (expresszuschnitt). Price is our estimate.",
)

BRACKET_GAH_SCHWERLAST = Product(
    key="bracket-gah-200x250",
    name="Schwerlastkonsole, feuerverzinkt (T-profile)",
    brand="GAH-Alberts",
    spec="200 x 250 mm, about 4 mm, rated 225 kg (retailer figure)",
    unit="piece", price=None, price_status="quote needed", price_date=D,
    supplier="Baumarkt / Eisenwaren",
    url="https://heunert.de/eisenwaren/befestigungstechnik/winkelverbinder/11125/gah-schwerlast-konsole-verzinkt-verschiedene-groessen",
    notes="Fallback if no maker: far stronger than needed, but bulky and galvanised; not the slim look.",
)

# ---------------------------------------------------------------- fixings
FISCHER_DUOXPAND_10x120_T = Product(
    key="fischer-duoxpand-10x120-t",
    name="Langschaftdübel DuoXpand with countersunk screw",
    brand="fischer",
    spec="DuoXpand 10 x 120 T (drill 10 mm); push-through fixing through the bracket and the gypsum board "
         "into the brick. Length to confirm after the test hole",
    unit="piece", price=2.20, price_status="estimate", price_date=D,
    supplier="toom / Hornbach / Bauhaus",
    url="https://www.fischer.de/de-de/produkte/langschaftduebel-rahmenduebel/langschaftduebel-duoxpand/"
        "langschaftduebel-duoxpand-mit-senkkopfschraube/duoxpand-t-r-2-komponenten-langschaftduebel-mit-schraube",
    notes="Approved for push-through fixing in masonry (ETA-22/0512); it must anchor in the brick, "
          "not in the board. Sold in packs of 50 or small retail packs.",
)

SPAX_PAN_4x20 = Product(
    key="spax-pan-4x20",
    name="SPAX Halbrundkopf (pan head), T-STAR plus",
    brand="SPAX",
    spec="4.0 x 20 mm, WIROX",
    unit="pack of 100", price=6.50, price_status="estimate", price_date=D, pack=100,
    supplier="toom / Hornbach",
    notes="Through the 10 mm bracket arm into the 19 mm shelf: 10 mm in the wood, 9 mm short of the top face.",
)

OSMO_3032_375 = Product(
    key="osmo-3032-0375",
    name="Hartwachs-Öl Original 3032, farblos seidenmatt",
    brand="Osmo",
    spec="0.375 l can; about 24 m2/l per coat (Osmo data sheet)",
    unit="can 0.375 l", price=18.00, price_status="estimate", price_date=D,
    supplier="toom / Hornbach / Bauhaus",
    url="https://www.osmo.de/en/finishes/interior-finishes/finishes-for-flooring/hartwachs-oel-original",
    notes="0.75 l listed at about 29-34 EUR on marketplaces. Two thin coats.",
)

ZUSCHNITT_CUT = Product(
    key="zuschnitt-cut",
    name="Zuschnitt (store cutting service), per cut",
    brand="toom",
    spec="panel saw cut; ask for the first cut to trim the factory edge",
    unit="cut", price=1.00, price_status="estimate", price_date=D,
    supplier="toom Baumarkt",
    notes="Some stores include a few cuts for free; others charge per cut.",
)
