app [handle] { pf: platform "./platform/main.roc" }

import pf.Pronto

## near-duplicates — every pair of cards whose fronts are within two edits of
## each other (Levenshtein over bytes), the work a deck import does before it
## asks the reader which to keep.

Inputs : { flashcard : List({ id : Str, front : Str }) }

plan : Inputs, U64, List(Str) -> List({ wasm : Str, input : Str })
plan = |_inputs, _seed, _outputs| []

## The edit distance of `a` and `b`, or `limit + 1` once it must exceed `limit`.
distance : List(U8), List(U8), U64 -> U64
distance = |a, b, limit| {
    la = List.len(a)
    lb = List.len(b)
    gap = if la > lb la - lb else lb - la
    if gap > limit {
        limit + 1
    } else {
        var $prev = List.with_capacity(lb + 1)
        var $j = 0
        while $j <= lb {
            $prev = $prev.append($j)
            $j = $j + 1
        }
        var $i = 0
        var $over = Bool.False
        while $i < la and !$over {
            ca = List.get(a, $i).ok_or(0)
            var $cur = List.with_capacity(lb + 1).append($i + 1)
            var $low = $i + 1
            var $k = 0
            while $k < lb {
                cb = List.get(b, $k).ok_or(0)
                diag = List.get($prev, $k).ok_or(0) + (if ca == cb 0 else 1)
                up = List.get($prev, $k + 1).ok_or(0) + 1
                left = List.get($cur, $k).ok_or(0) + 1
                v = diag.min(up).min(left)
                $low = $low.min(v)
                $cur = $cur.append(v)
                $k = $k + 1
            }
            $over = $low > limit
            $prev = $cur
            $i = $i + 1
        }
        if $over limit + 1 else List.get($prev, lb).ok_or(0).min(limit + 1)
    }
}

finish : Inputs, List(Str) -> { pairs : List({ a : Str, b : Str, distance : U64 }) }
finish = |{ flashcard }, _outputs| {
    fronts = flashcard.map(|c| Str.to_utf8(c.front))
    n = List.len(flashcard)
    var $pairs = []
    var $i = 0
    while $i < n {
        fa = List.get(fronts, $i).ok_or([])
        var $j = $i + 1
        while $j < n {
            d = distance(fa, List.get(fronts, $j).ok_or([]), 2)
            if d <= 2 {
                ida = List.get(flashcard, $i).map_ok(|c| c.id).ok_or("")
                idb = List.get(flashcard, $j).map_ok(|c| c.id).ok_or("")
                $pairs = $pairs.append({ a: ida, b: idb, distance: d })
            }
            $j = $j + 1
        }
        $i = $i + 1
    }
    { pairs: $pairs }
}

queries : Dict(Str, Str)
queries = Dict.empty()

handle = Pronto.computation({ reads: ["flashcard"], queries, plan, finish })

expect distance(Str.to_utf8("kitten"), Str.to_utf8("sitting"), 5) == 3
expect distance(Str.to_utf8("bear"), Str.to_utf8("pear"), 2) == 1
expect distance(Str.to_utf8("abcdef"), Str.to_utf8("x"), 2) == 3
expect finish({ flashcard: [{ id: "1", front: "bear" }, { id: "2", front: "pear" }, { id: "3", front: "zebra" }] }, []).pairs == [{ a: "1", b: "2", distance: 1 }]
