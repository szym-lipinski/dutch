# ♥ dutch

👉 **Zagraj w przeglądarce:** [https://szym-lipinski.github.io/dutch/](https://szym-lipinski.github.io/dutch/)

Turowa przeglądarkowa gra karciana pamięci, taktyki i blefu w stylistyce projektu **icecream**. Projekt jest **open source** (licencja MIT) i działa bezpośrednio jako statyczna strona na **GitHub Pages** bez żadnego kroku budowania.

## 🎮 Zasady gry

1. W grze używana jest standardowa talia **52 kart** (bez dżokerów).
2. Celem rozdania jest zakończenie z **jak najmniejszą sumą punktów** na swoich zakrytych kartach.
3. Przed startem wybierasz układ na **4, 5, 6 lub 8 kart** na gracza, poziom bota, format rozgrywki (*1 rozdanie* lub *Mecz do 50 pkt*) oraz wariant zasad (*Klasyczny* lub *🔥 Chaos*).
4. Na starcie rundy sam wybierasz **dowolne 2 swoje karty**, które chcesz odkryć i zapamiętać, po czym zakrywasz je klikając **„Gotowe — zakryj i graj!”**.
5. **Wartości kart i moce specjalne:**
   - **Król Czerwony (`K♥`, `K♦`)**: **0 pkt** (najlepsza karta w grze!)
   - **As (`A`)**: **1 pkt**
   - **Karty `2`–`10`**: wartość nominalna (**2–10 pkt**)
   - **Walet (`J`)**: **11 pkt** · *Moc przy odrzuceniu w turze z talii:* **Zamiana w ciemno** jednej Twojej karty z jedną kartą przeciwnika
   - **Dama (`Q`)**: **12 pkt** · *Moc przy odrzuceniu w turze z talii:* **Podgląd** jednej wybranej zakrytej karty na stole
   - **Król Czarny (`K♠`, `K♣`)**: **13 pkt**
6. **W swojej turze możesz:**
   - **Zrzucić pasującą kartę** — po prostu **przeciągnij swoją zakrytą kartę na środek stołu**! Jeśli jej figura zgadza się z górą stosu odrzuconych, pozbywasz się karty, a pozostałe karty automatycznie się środkują. Pomyłka oznacza **+1 zakrytą kartę karną**.
   - **Dobrać kartę z talii (`D` / `Spacja`) lub wziąć ze stosu odrzuconych** — karta trafia na pierwszy plan do Twojej ręki (**„✋ Trzymasz w ręku”**); możesz wymienić ją z jedną ze swoich kart (`1–8` lub przeciągnięciem) albo odrzucić kartę z talii na środek.
   - **Zawołać `DUTCH!` (`C`)** — zamiast dobierania karty, gdy czujesz, że masz najmniej punktów. Przeciwnik wykonuje **jedną ostatnią turę**, po czym wszyscy odsłaniają karty!
     - W trybie **Klasycznym** karty gracza wywołującego `DUTCH!` są chronione przed Waletem.
     - W wariancie **🔥 Chaos** wywołanie `DUTCH!` **nie blokuje** przed zamianą kart Waletem!

## 🚀 Uruchomienie lokalne

```bash
python3 -m http.server 8090
```

Następnie otwórz `http://localhost:8090` w przeglądarce.

## 📄 Licencja

Ten projekt jest udostępniany na licencji [MIT](LICENSE).
