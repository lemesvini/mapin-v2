import { StyleSheet, Text, View, useColorScheme } from "react-native";

const ABOUT_TEXT =
  "Mapin é um espaço simples para descobrir, registrar e compartilhar lugares especiais. Crie pins, explore o mapa e acompanhe histórias deixadas por pessoas em cada canto da cidade. Feito para conectar.";

export default function AboutModal() {
  const isDark = useColorScheme() === "dark";

  return (
    <View style={styles.container}>
      <Text style={[styles.title, { color: isDark ? "#FFFFFF" : "#11181C" }]}>
        Sobre o Mapin
      </Text>
      <Text style={[styles.body, { color: isDark ? "#C7C7CC" : "#3A3A3C" }]}>
        {ABOUT_TEXT}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    paddingHorizontal: 24,
    paddingTop: 24,
    paddingBottom: 28,
    gap: 12,
  },
  title: {
    fontSize: 18,
    fontWeight: "700",
    textAlign: "center",
  },
  body: {
    fontSize: 17,
    lineHeight: 25,
  },
});
