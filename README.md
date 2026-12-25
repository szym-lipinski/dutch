# ♥ dutch

👉 **Zagraj w przeglądarce:** [https://szym-lipinski.github.io/dutch/](https://szym-lipinski.github.io/dutch/)

Turowa przeglądarkowa gra karciana pamięci, taktyki i blefu w stylistyce projektu **icecream**. Projekt jest **open source** (licencja MIT) i działa bezpośrednio jako statyczna strona na **GitHub Pages** bez żadnego kroku budowania.

## 🎮 Zasady gry

1. W grze używana jest standardowa talia **52 kart** (bez dżokerów).
2. Celem rozdania jest zakończenie z **jak najmniejszą sumą punktów** na swoich zakrytych kartach.
3. Przed startem wybierasz układ na **4, 5, 6 lub 8 kart** na gracza, poziom bota (*Łatwy*, *Średni*, *Trudny*), format rozgrywki (*1 rozdanie* lub *Mecz do 50 pkt*) oraz wariant zasad (*Klasyczny* lub *🔥 Chaos*).
4. Na starcie rundy sam wybierasz **dowolne 2 swoje karty**, które chcesz odkryć i zapamiętać.
5. **Wartości kart i moce specjalne:**
   - **Król Czerwony (`K♥`, `K♦`)**: **0 pkt** (najlepsza karta w grze!)
   - **As (`A`)**: **1 pkt**
   - **Karty `2`–`10`**: wartość nominalna (**2–10 pkt**)
   - **Walet (`J`)**: **11 pkt** · *Moc przy każdym wyrzuceniu na środek (odrzucenie z talii, wymiana kartą z talii lub stosu, a także zrzucenie pasującej pary):* **Zamiana w ciemno** jednej Twojej karty z jedną kartą przeciwnika
   - **Dama (`Q`)**: **12 pkt** · *Moc przy każdym wyrzuceniu na środek (odrzucenie z talii, wymiana kartą z talii lub stosu, a także zrzucenie pasującej pary):* **Podgląd** jednej wybranej zakrytej karty na stole
   - **Król Czarny (`K♠`, `K♣`)**: **13 pkt**
6. **Przebieg rozgrywki:**
   - **Zrzucanie kart (przed ruchem i od razu po własnym ruchu):** przeciągnij swoją pasującą zakrytą kartę na środek stołu! Po udanym zrzucie pozostałe karty automatycznie się środkują; pomyłka oznacza **+1 zakrytą kartę karną**.
   - **Dobieranie i trzymanie w ręku:** kliknij talię lub stos odrzuconych, aby podnieść kartę do ręki, a następnie kliknij lub przeciągnij ją na wybraną swoją kartę, by wymienić.
   - **Zawołanie `DUTCH!` (`C`):** daje przeciwnikowi **jedną ostatnią turę**, po czym wszyscy odsłaniają karty! W trybie *Klasycznym* Twoje karty są chronione przed Waletem; w wariancie **🔥 Chaos** Walet działa nawet po zawołaniu `DUTCH!`.

## 🤖 Sztuczna inteligencja bota

Bot gra w 100% uczciwie (nigdy nie czyta nieodkrytych kart z pamięci silnika) i na wyższych poziomach wykorzystuje:
- **Kombinacje zrzutu po własnym ruchu (`post-move burn`)** — potrafi celowo odrzucić dobrany duplikat lub wymienić jedną z par, aby natychmiast zrzucić swoją drugą pasującą kartę.
- **Liczenie kart** — dynamicznie wylicza wartość oczekiwaną nieodkrytych kart na podstawie historii stosu odrzuconych i znanych kart.
- **Łańcuchy mocy `Q` / `J`** — preferuje wyrzucanie własnej Damy lub Waleta podczas wymiany z talii, aby aktywować dodatkowy podgląd lub zamianę w ciemno.
- **Taktykę obronną i śledzenie ruchów gracza** — na poziomie *Trudnym* unika wyrzucania figur, które wie, że trzymasz, zapamiętuje karty wzięte przez Ciebie ze stosu odrzuconych oraz celuje Damą i Waletem w sloty, które wymieniałeś z talii.

## 🚀 Uruchomienie lokalne

```bash
python3 -m http.server 8090
```

Następnie otwórz `http://localhost:8090` w przeglądarce.

## 📄 Licencja

Ten projekt jest udostępniany na licencji [MIT](LICENSE).
