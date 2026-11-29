app [handle] { pf: platform "./platform/main.roc" }

import pf.Pronto

Inputs : { article : List({ id : Str, words : U64 }) }

plan : Inputs, U64, List(Str) -> List({ wasm : Str, input : Str })
plan = |{ article }, _seed, outputs| if List.is_empty(outputs) { article.map(|a| { wasm: "count", input: a.id }) } else { [] }

finish : Inputs, List(Str) -> { long : List(Str), words : U64 }
finish = |{ article }, _outputs| { long: article.keep_if(|a| a.words > 100).map(|a| a.id), words: article.fold(0, |sum, a| sum + a.words) }

queries : Dict(Str, Str)
queries = Dict.empty()

handle = Pronto.computation({ reads: ["article"], queries, plan, finish })
