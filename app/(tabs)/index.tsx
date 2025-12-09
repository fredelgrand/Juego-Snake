import React, { useState, useEffect, useCallback, useRef } from 'react';
// Importación correcta de expo-av
import { Audio } from 'expo-av'; 
import {
  View,
  Text,
  TouchableOpacity,
  StyleSheet,
  SafeAreaView,
  Modal,
  ScrollView
} from 'react-native';

// 1. DEFINICIÓN DE ARCHIVOS DE SONIDO (ASSETS)
// Asegúrate de tener estos archivos en tu carpeta assets:
const soundMenu = require("../../assets/inicio.mp3"); // Música del Menú
const soundEasy = require("../../assets/modonavideño.mp3"); // Música Modo navideño
const soundHard = require("../../assets/mododificil.mp3"); // Música Modo normal
const soundEat = require("../../assets/comer.mp3"); // Efecto al comer
const soundSpecialEat = require("../../assets/comer.mp3"); // Efecto al comer especial (puedes usar otro sonido)
const soundGameOver = require("../../assets/game_over.mp3"); // Efecto Game Over

// Constantes del juego
const GRID_SIZE = 20;
const CELL_SIZE = 20;

const SPEEDS = {
  facil: 200,
  medio: 120,
  dificil: 70,
};

const DIRECTIONS = {
  UP: { x: 0, y: -1 },
  DOWN: { x: 0, y: 1 },
  LEFT: { x: -1, y: 0 },
  RIGHT: { x: 1, y: 0 },
};

// Tipos de frutas
const FRUIT_TYPES = {
  NORMAL: 'normal',
  SPECIAL: 'special',
};

export default function SnakeGame() {
  // 2. ESTADO PARA GESTIONAR LA MÚSICA DE FONDO (Looping)
  // soundObject: Para la música de fondo
  const [soundObject, setSoundObject] = useState(null);
  const [currentMusic, setCurrentMusic] = useState(null); // Track de música actual
  const [showInstructions, setShowInstructions] = useState(false); // Modal de instrucciones

  // Estados del juego
  const [gameStarted, setGameStarted] = useState(false);
  const [difficulty, setDifficulty] = useState('medio');
  const [isChristmas, setIsChristmas] = useState(false);
  const [snake, setSnake] = useState([{ x: 10, y: 10 }]);
  const [food, setFood] = useState({ x: 15, y: 15, type: FRUIT_TYPES.NORMAL });
  const [specialFood, setSpecialFood] = useState(null); // Fruta especial
  const [direction, setDirection] = useState(DIRECTIONS.RIGHT);
  const [nextDirection, setNextDirection] = useState(DIRECTIONS.RIGHT);
  const [score, setScore] = useState(0);
  const [gameOver, setGameOver] = useState(false);
  const [highScore, setHighScore] = useState(0);
  const [specialFoodTimer, setSpecialFoodTimer] = useState(null); // Timer para fruta especial

  // Referencia para el intervalo del juego
  const gameLoopRef = useRef(null);
  const specialFoodTimerRef = useRef(null);

  // --- LÓGICA DE AUDIO ---

  // 3. FUNCIÓN PARA CARGAR Y REPRODUCIR MÚSICA DE FONDO (Looping)
  const playBackgroundSound = useCallback(async (file) => {
    try {
      // Solo reproducir si la música es diferente
      if (currentMusic === file) return;
      
      // Detener y descargar el sonido de fondo anterior si existe
      if (soundObject) {
        await soundObject.stopAsync();
        await soundObject.unloadAsync();
      }
      
      const { sound } = await Audio.Sound.createAsync(file);
      setSoundObject(sound);
      setCurrentMusic(file);

      await sound.setIsLoopingAsync(true);
      await sound.playAsync();
      
    } catch (e) {
      console.error("Error al reproducir la música de fondo:", e);
    }
  }, [soundObject, currentMusic]);

  // 4. FUNCIÓN PARA DETENER Y DESCARGAR MÚSICA DE FONDO
  const stopBackgroundSound = useCallback(async () => {
    if (soundObject) {
      // Detiene la reproducción y descarga el audio
      await soundObject.stopAsync();
      await soundObject.unloadAsync();
      // Limpia el estado
      setSoundObject(null); 
      setCurrentMusic(null);
    }
  }, [soundObject]);

  // 5. FUNCIÓN PARA REPRODUCIR EFECTOS DE SONIDO (One-shot)
  const playFX = useCallback(async (file) => {
    try {
      const { sound } = await Audio.Sound.createAsync(file, { shouldPlay: true });
      
      // Usa un evento para descargar automáticamente al finalizar
      sound.setOnPlaybackStatusUpdate(async (status) => {
        if (status.didJustFinish) {
          await sound.unloadAsync();
        }
      });
      
    } catch (e) {
      console.error("Error al reproducir el efecto de sonido:", e);
    }
  }, []);

  // 6. EFECTO PARA LIMPIAR EL OBJETO DE MÚSICA DE FONDO AL DESMONTAR
  useEffect(() => {
    // Esta función de limpieza se ejecuta al desmontar el componente.
    return () => {
      if (soundObject) {
        soundObject.unloadAsync();
      }
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
      }
      if (specialFoodTimerRef.current) {
        clearTimeout(specialFoodTimerRef.current);
      }
    };
  }, []);

  // 7. EFECTO PARA GESTIONAR LA MÚSICA DE FONDO EN EL CAMBIO DE PANTALLA
  useEffect(() => {
    let newMusicFile;

    if (!gameStarted) {
      // Menú Principal
      newMusicFile = soundMenu;
    } else {
      // Juego Iniciado
      if (isChristmas) {
        newMusicFile = soundEasy; // Modo Navideño
      } else {
        newMusicFile = soundHard; // Modo Clásico
      }
    }
    
    // Reproducir la música de fondo
    playBackgroundSound(newMusicFile);

  }, [gameStarted, difficulty, isChristmas, playBackgroundSound]);

  // Generar posición aleatoria
  const generateRandomPosition = useCallback(() => {
    return {
      x: Math.floor(Math.random() * GRID_SIZE),
      y: Math.floor(Math.random() * GRID_SIZE),
    };
  }, []);

  // Verificar si una posición está ocupada
  const isPositionOccupied = useCallback((position, excludeFood = false) => {
    // Verificar si está en la serpiente
    const onSnake = snake.some(
      segment => segment.x === position.x && segment.y === position.y
    );
    
    // Verificar si está en la comida normal
    const onNormalFood = !excludeFood && food && 
      food.x === position.x && food.y === position.y;
    
    // Verificar si está en la comida especial
    const onSpecialFood = specialFood && 
      specialFood.x === position.x && specialFood.y === position.y;
    
    return onSnake || onNormalFood || onSpecialFood;
  }, [snake, food, specialFood]);

  // Generar comida normal
  const generateNormalFood = useCallback(() => {
    let newFood;
    let attempts = 0;
    const maxAttempts = GRID_SIZE * GRID_SIZE;
    
    do {
      newFood = {
        ...generateRandomPosition(),
        type: FRUIT_TYPES.NORMAL,
      };
      attempts++;
    } while (isPositionOccupied(newFood, true) && attempts < maxAttempts);
    
    return newFood;
  }, [generateRandomPosition, isPositionOccupied]);

  // Generar comida especial
  const generateSpecialFood = useCallback(() => {
    // 50% de probabilidad de aparecer
    if (Math.random() < 0.5) return null;
    
    let newFood;
    let attempts = 0;
    const maxAttempts = GRID_SIZE * GRID_SIZE;
    
    do {
      newFood = {
        ...generateRandomPosition(),
        type: FRUIT_TYPES.SPECIAL,
      };
      attempts++;
    } while (isPositionOccupied(newFood, false) && attempts < maxAttempts);
    
    return newFood;
  }, [generateRandomPosition, isPositionOccupied]);

  // Iniciar timer para comida especial
  const startSpecialFoodTimer = useCallback(() => {
    // Limpiar timer anterior si existe
    if (specialFoodTimerRef.current) {
      clearTimeout(specialFoodTimerRef.current);
    }
    
    // La comida especial desaparece después de 10 segundos
    specialFoodTimerRef.current = setTimeout(() => {
      setSpecialFood(null);
    }, 10000); // 10 segundos
  }, []);

  // Reiniciar el juego
  const resetGame = () => {
    setSnake([{ x: 10, y: 10 }]);
    setFood(generateNormalFood()); 
    setSpecialFood(null);
    setDirection(DIRECTIONS.RIGHT);
    setNextDirection(DIRECTIONS.RIGHT);
    setScore(0);
    setGameOver(false);
    setGameStarted(true);
    
    // Limpiar timer de comida especial
    if (specialFoodTimerRef.current) {
      clearTimeout(specialFoodTimerRef.current);
      specialFoodTimerRef.current = null;
    }
  };

  // Iniciar juego con dificultad y modo seleccionado
  const startGame = (diff, christmas = false) => {
    setDifficulty(diff);
    setIsChristmas(christmas);
    setSnake([{ x: 10, y: 10 }]);
    setFood(generateNormalFood());
    setSpecialFood(null);
    setDirection(DIRECTIONS.RIGHT);
    setNextDirection(DIRECTIONS.RIGHT);
    setScore(0);
    setGameOver(false);
    setGameStarted(true);
    
    // Limpiar timer de comida especial
    if (specialFoodTimerRef.current) {
      clearTimeout(specialFoodTimerRef.current);
      specialFoodTimerRef.current = null;
    }
  };

  // Manejar cambio de dirección
  const handleDirectionChange = (newDirection) => {
    if (snake.length > 1) {
        const isOppositeDirection =
          (direction.x === 1 && newDirection.x === -1) ||
          (direction.x === -1 && newDirection.x === 1) ||
          (direction.y === 1 && newDirection.y === -1) ||
          (direction.y === -1 && newDirection.y === 1);

        if (isOppositeDirection) {
          return;
        }
    }
    setNextDirection(newDirection);
  };

  // Función para manejar comer comida
  const handleEatFood = useCallback((foodType) => {
    if (foodType === FRUIT_TYPES.NORMAL) {
      // 🍽️ SONIDO: Comer normal
      playFX(soundEat);
      const newScore = score + 10;
      setScore(newScore);
      setFood(generateNormalFood());
      
      // Actualizar high score si es necesario
      if (newScore > highScore) {
        setHighScore(newScore);
      }
    } else if (foodType === FRUIT_TYPES.SPECIAL) {
      // 🔊 SONIDO: Comer especial
      playFX(soundSpecialEat);
      const newScore = score + 30; // Más puntos por fruta especial
      setScore(newScore);
      setSpecialFood(null);
      
      // Actualizar high score si es necesario
      if (newScore > highScore) {
        setHighScore(newScore);
      }
    }
  }, [score, highScore, playFX, generateNormalFood]);

  // Loop principal del juego
  useEffect(() => {
    if (!gameStarted || gameOver) return;

    // Generar comida especial cada 15-25 segundos
    const specialFoodInterval = setInterval(() => {
      if (!specialFood && gameStarted && !gameOver) {
        const newSpecialFood = generateSpecialFood();
        if (newSpecialFood) {
          setSpecialFood(newSpecialFood);
          startSpecialFoodTimer();
        }
      }
    }, Math.random() * 10000 + 15000); // Entre 15 y 25 segundos

    // Limpiar intervalo anterior si existe
    if (gameLoopRef.current) {
      clearInterval(gameLoopRef.current);
    }

    gameLoopRef.current = setInterval(() => {
      setDirection(nextDirection); 

      setSnake(prevSnake => {
        const newHead = {
          x: prevSnake[0].x + nextDirection.x,
          y: prevSnake[0].y + nextDirection.y,
        };

        // Colisión con paredes o consigo mismo
        const hitWall = newHead.x < 0 || newHead.x >= GRID_SIZE || newHead.y < 0 || newHead.y >= GRID_SIZE;
        const hitSelf = prevSnake.some(
          (segment, index) => index !== 0 && segment.x === newHead.x && segment.y === newHead.y
        );

        if (hitWall || hitSelf) {
          // 🛑 SONIDO: Game Over
          playFX(soundGameOver);
          setGameOver(true);
          if (score > highScore) {
            setHighScore(score);
          }
          // Limpiar intervalos
          if (gameLoopRef.current) {
            clearInterval(gameLoopRef.current);
            gameLoopRef.current = null;
          }
          clearInterval(specialFoodInterval);
          return prevSnake;
        }

        let newSnake = [newHead, ...prevSnake];
        let ateSomething = false;
        let ateFoodType = FRUIT_TYPES.NORMAL;

        // Comer comida normal
        const ateNormalFood = newHead.x === food.x && newHead.y === food.y;

        // Comer comida especial
        const ateSpecialFood = specialFood && 
          newHead.x === specialFood.x && newHead.y === specialFood.y;

        if (ateNormalFood) {
          ateSomething = true;
          ateFoodType = FRUIT_TYPES.NORMAL;
        } else if (ateSpecialFood) {
          ateSomething = true;
          ateFoodType = FRUIT_TYPES.SPECIAL;
          // Limpiar timer de comida especial
          if (specialFoodTimerRef.current) {
            clearTimeout(specialFoodTimerRef.current);
            specialFoodTimerRef.current = null;
          }
        }

        if (ateSomething) {
          handleEatFood(ateFoodType);
          
          // Si es comida especial, alarga 2 segmentos en lugar de 1
          if (ateFoodType === FRUIT_TYPES.SPECIAL) {
            // Agregar un segmento extra
            newSnake = [...newSnake];
          }
          // La comida normal ya alarga 1 segmento por no hacer pop()
        } else {
          newSnake.pop();
        }

        return newSnake;
      });
    }, SPEEDS[difficulty]);

    return () => {
      if (gameLoopRef.current) {
        clearInterval(gameLoopRef.current);
        gameLoopRef.current = null;
      }
      clearInterval(specialFoodInterval);
    };
  }, [
    gameStarted,
    gameOver,
    nextDirection,
    food,
    specialFood,
    difficulty,
    score,
    highScore,
    generateNormalFood,
    generateSpecialFood,
    startSpecialFoodTimer,
    handleEatFood,
    playFX,
  ]);

  // Funciones de tema y Renderizado
  const getBackgroundColor = () => {
    return isChristmas ? '#166a33' : '#667eea';
  };

  const getSnakeColor = () => {
    return isChristmas ? '#ffe500' : '#00ff88';
  };

  const getFoodEmoji = (type) => {
    if (type === FRUIT_TYPES.SPECIAL) {
      return isChristmas ? '🍪' : '🌟'; // Galleta en navidad, estrella en modo normal
    }
    return isChristmas ? '🎄' : '🍎';
  };

  const getSnakeHeadEmoji = () => {
    return isChristmas ? '🎅' : '🐍';
  };

  const getFoodDescription = (type) => {
    if (type === FRUIT_TYPES.SPECIAL) {
      return isChristmas ? 'Galleta (+2)' : 'Fruta Especial (+2)';
    }
    return isChristmas ? 'Árbol (+1)' : 'Manzana (+1)';
  };

  // Componente Modal de Instrucciones
  const InstructionsModal = () => (
    <Modal
      visible={showInstructions}
      transparent={true}
      animationType="slide"
      onRequestClose={() => setShowInstructions(false)}
    >
      <View style={styles.modalOverlay}>
        <View style={styles.modalContainer}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <Text style={styles.modalTitle}>📋 INSTRUCCIONES DEL JUEGO</Text>
            
            <View style={styles.instructionSection}>
              <Text style={styles.sectionTitle}>🎮 CÓMO JUGAR</Text>
              <Text style={styles.instructionText}>
                • Controla la serpiente con los botones direccionales
                • Evita chocar contra las paredes y contra ti mismo
                • Come la fruta para crecer y sumar puntos
                • Cuanto más larga sea la serpiente, más difícil será moverse
              </Text>
            </View>

            <View style={styles.instructionSection}>
              <Text style={styles.sectionTitle}>🍎 FRUTAS Y PUNTOS</Text>
              <View style={styles.fruitInfo}>
                <Text style={styles.fruitEmojiInfo}>🍎 / 🎄</Text>
                <View style={styles.fruitDetails}>
                  <Text style={styles.fruitName}>Fruta Normal</Text>
                  <Text style={styles.fruitDescription}>+10 puntos | +1 segmento</Text>
                </View>
              </View>
              
              <View style={styles.fruitInfo}>
                <Text style={styles.fruitEmojiInfo}>🌟 / 🍪</Text>
                <View style={styles.fruitDetails}>
                  <Text style={styles.fruitName}>Fruta Especial</Text>
                  <Text style={styles.fruitDescription}>+30 puntos | +2 segmentos</Text>
                  <Text style={styles.fruitNote}>Aparece temporalmente cada 15-25 segundos</Text>
                </View>
              </View>
            </View>

            <View style={styles.instructionSection}>
              <Text style={styles.sectionTitle}>🎯 MODOS DE JUEGO</Text>
              
              <View style={styles.modeInfo}>
                <Text style={styles.modeTitle}>🎄 MODO NAVIDEÑO</Text>
                <Text style={styles.modeDescription}>
                  • Temática navideña especial
                  • Música festiva
                  • Frutas: 🎄 (árbol) y 🍪 (galleta)
                  • Serpiente: 🎅 (Santa Claus)
                </Text>
              </View>
              
              <View style={styles.modeInfo}>
                <Text style={styles.modeTitle}>🐍 MODO CLÁSICO</Text>
                <Text style={styles.modeDescription}>
                  • Estilo tradicional Snake
                  • Frutas: 🍎 (manzana) y 🌟 (estrella)
                  • Serpiente: 🐍 (clásica)
                </Text>
              </View>
            </View>

            <View style={styles.instructionSection}>
              <Text style={styles.sectionTitle}>⚙️ DIFICULTADES</Text>
              
              <View style={styles.difficultyRow}>
                <View style={[styles.difficultyBadge, { backgroundColor: '#84fab0' }]}>
                  <Text style={styles.difficultyText}>😊 FÁCIL</Text>
                  <Text style={styles.difficultySubtext}>Velocidad lenta</Text>
                </View>
                
                <View style={[styles.difficultyBadge, { backgroundColor: '#ffd89b' }]}>
                  <Text style={styles.difficultyText}>😎 MEDIO</Text>
                  <Text style={styles.difficultySubtext}>Velocidad normal</Text>
                </View>
                
                <View style={[styles.difficultyBadge, { backgroundColor: '#813434ff' }]}>
                  <Text style={[styles.difficultyText, { color: '#fff' }]}>😈 DIFÍCIL</Text>
                  <Text style={[styles.difficultySubtext, { color: '#fff' }]}>Velocidad rápida</Text>
                </View>
              </View>
            </View>

            <View style={styles.instructionSection}>
              <Text style={styles.sectionTitle}>🏆 RÉCORDS</Text>
              <Text style={styles.instructionText}>
                • Tu récord más alto se guarda automáticamente
                • Intenta superar tu propia puntuación
                • Las frutas especiales te ayudan a conseguir más puntos rápido
              </Text>
            </View>

            <View style={styles.instructionSection}>
              <Text style={styles.sectionTitle}>🎵 AUDIO</Text>
              <Text style={styles.instructionText}>
                • Cada modo tiene su propia música
                • Efectos de sonido al comer y game over
                • La música cambia automáticamente entre pantallas
              </Text>
            </View>

            <TouchableOpacity
              style={styles.closeButton}
              onPress={() => setShowInstructions(false)}
            >
              <Text style={styles.closeButtonText}>ENTENDIDO 👌</Text>
            </TouchableOpacity>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );

  // Pantalla de menú principal
  if (!gameStarted) {
    return (
      <SafeAreaView style={[styles.container, { backgroundColor: '#85ea66ff' }]}>
        <InstructionsModal />
        
        <View style={styles.menuContainer}>
          <Text style={styles.title}>SNAKE GAME</Text>
          <Text style={styles.subtitle}>
            Toca los botones para mover la serpiente
          </Text>
          
          {/* Botón de Instrucciones */}
          <TouchableOpacity
            style={styles.instructionsButton}
            onPress={() => setShowInstructions(true)}
          >
            <Text style={styles.instructionsButtonText}>
              📋 VER INSTRUCCIONES
            </Text>
          </TouchableOpacity>

          {/* Modo Clásico */}
          <View style={[styles.section, styles.modoclasico]}>
            <Text style={styles.sectionTitle}>Modo Clásico</Text>
            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={[styles.button, styles.buttonEasy]}
                onPress={() => startGame('facil', false)}
              >
                <Text style={styles.buttonText}>Fácil 😊</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.button, styles.buttonMedium]}
                onPress={() => startGame('medio', false)}
              >
                <Text style={styles.buttonText}>Medio 😎</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.button, styles.buttonHard]}
                onPress={() => startGame('dificil', false)}
              >
                <Text style={styles.buttonText}>Difícil 😈</Text>
              </TouchableOpacity>
            </View>
          </View>

          {/* Modo Navideño */}
          <View style={[styles.section, styles.christmasSection]}>
            <Text style={styles.christmasTitle}>
              🎄 Modo Navideño 🎅
            </Text>
            <View style={styles.buttonRow}>
              <TouchableOpacity
                style={[styles.button, styles.buttonChristmas]}
                onPress={() => startGame('facil', true)}
              >
                <Text style={styles.buttonChristmasText}>Fácil ⛄</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.button, styles.buttonChristmas]}
                onPress={() => startGame('medio', true)}
              >
                <Text style={styles.buttonChristmasText}>Medio 🎁</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.button, styles.buttonChristmas]}
                onPress={() => startGame('dificil', true)}
              >
                <Text style={styles.buttonChristmasText}>Difícil 🔥</Text>
              </TouchableOpacity>
            </View>
          </View>
          
          {/* Récord actual */}
          {highScore > 0 && (
            <View style={styles.highScoreContainer}>
              <Text style={styles.highScoreText}>
                🏆 Récord: {highScore} puntos
              </Text>
            </View>
          )}
          
          {/* Información rápida */}
          <View style={styles.quickInfo}>
            <Text style={styles.quickInfoText}>
              🍎 +1 segmento | {isChristmas ? '🍪' : '🌟'} +2 segmentos
            </Text>
          </View>
        </View>
      </SafeAreaView>
    );
  }

  // Pantalla de juego
  return (
    <SafeAreaView
      style={[
        styles.container,
        { backgroundColor: getBackgroundColor() }
      ]}
    >
      {/* Encabezado navideño */}
      {isChristmas && (
        <Text style={styles.christmasHeader}>
          🎄 ¡FELIZ NAVIDAD! 🎄
        </Text>
      )}

      {/* Panel de estadísticas */}
      <View style={styles.statsContainer}>
        <View style={styles.statBox}>
          <Text style={styles.statLabel}>Puntuación</Text>
          <Text style={styles.statValue}>{score}</Text>
        </View>

        <View style={styles.statBox}>
          <Text style={styles.statLabel}>Dificultad</Text>
          <Text style={styles.statValue}>
            {difficulty === 'facil' && '😊'}
            {difficulty === 'medio' && '😎'}
            {difficulty === 'dificil' && '🔥'}
          </Text>
        </View>

        <View style={styles.statBox}>
          <Text style={styles.statLabel}>Longitud</Text>
          <Text style={styles.statValue}>{snake.length}</Text>
        </View>
      </View>

      {/* Indicador de fruta especial */}
      {specialFood && (
        <View style={styles.specialFoodIndicator}>
          <Text style={styles.specialFoodText}>
            ⏳ {getFoodEmoji(FRUIT_TYPES.SPECIAL)} {getFoodDescription(FRUIT_TYPES.SPECIAL)}
          </Text>
        </View>
      )}

      {/* Tablero de juego */}
      <View
        style={[
          styles.gameBoard,
          {
            backgroundColor: isChristmas ? '#1a1a1a' : '#1a1a2e',
            borderColor: isChristmas ? '#ffe500' : '#764ba2',
          },
        ]}
      >
        {/* Serpiente */}
        {snake.map((segment, index) => (
          <View
            key={`snake-${index}-${segment.x}-${segment.y}`}
            style={[
              styles.snakeSegment,
              {
                left: segment.x * CELL_SIZE,
                top: segment.y * CELL_SIZE,
                backgroundColor: getSnakeColor(),
              }, 
            ]}
          >
            {index === 0 && (
              <Text style={styles.snakeHead}>
                {getSnakeHeadEmoji()}
              </Text>
            )}
          </View>
        ))}

        {/* Comida normal */}
        <View
          style={[
            styles.food,
            {
              left: food.x * CELL_SIZE,
              top: food.y * CELL_SIZE,
              borderColor: isChristmas ? '#ff0000' : '#ff6b6b',
            },
          ]}
        >
          <Text style={styles.foodEmoji}>
            {getFoodEmoji(FRUIT_TYPES.NORMAL)}
          </Text>
        </View>

        {/* Comida especial */}
        {specialFood && (
          <View
            style={[
              styles.specialFood,
              {
                left: specialFood.x * CELL_SIZE,
                top: specialFood.y * CELL_SIZE,
                borderColor: isChristmas ? '#ffd700' : '#00ffff',
              },
            ]}
          >
            <Text style={styles.specialFoodEmoji}>
              {getFoodEmoji(FRUIT_TYPES.SPECIAL)}
            </Text>
            {specialFoodTimer && (
              <View style={styles.specialFoodTimer}>
                <View style={styles.timerBar} />
              </View>
            )}
          </View>
        )}
      </View>

      {/* Leyenda de frutas */}
      <View style={styles.fruitLegend}>
        <View style={styles.fruitItem}>
          <Text style={styles.fruitEmoji}>{getFoodEmoji(FRUIT_TYPES.NORMAL)}</Text>
          <Text style={styles.fruitText}>+1 segmento</Text>
        </View>
        <View style={styles.fruitItem}>
          <Text style={styles.fruitEmoji}>{getFoodEmoji(FRUIT_TYPES.SPECIAL)}</Text>
          <Text style={styles.fruitText}>+2 segmentos</Text>
        </View>
      </View>

      {/* Controles direccionales */}
      <View style={styles.controlsContainer}>
        <View style={styles.controlRow}>
          <TouchableOpacity
            style={styles.controlButton}
            onPress={() => handleDirectionChange(DIRECTIONS.UP)}
          >
            <Text style={styles.controlText}>↑</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.controlRow}>
          <TouchableOpacity
            style={styles.controlButton}
            onPress={() => handleDirectionChange(DIRECTIONS.LEFT)}
          >
            <Text style={styles.controlText}>←</Text>
          </TouchableOpacity>

          <View style={styles.controlSpacer} />

          <TouchableOpacity
            style={styles.controlButton}
            onPress={() => handleDirectionChange(DIRECTIONS.RIGHT)}
          >
            <Text style={styles.controlText}>→</Text>
          </TouchableOpacity>
        </View>

        <View style={styles.controlRow}>
          <TouchableOpacity
            style={styles.controlButton}
            onPress={() => handleDirectionChange(DIRECTIONS.DOWN)}
          >
            <Text style={styles.controlText}>↓</Text>
          </TouchableOpacity>
        </View>
      </View>

      {/* Panel inferior */}
      <View style={styles.bottomPanel}>
        <Text style={styles.highScoreText}>
          🏆 Récord: {highScore}
        </Text>
        <TouchableOpacity
          style={styles.menuButton}
          onPress={() => {
            if (gameLoopRef.current) {
              clearInterval(gameLoopRef.current);
              gameLoopRef.current = null;
            }
            if (specialFoodTimerRef.current) {
              clearTimeout(specialFoodTimerRef.current);
              specialFoodTimerRef.current = null;
            }
            setGameStarted(false);
          }}
        >
          <Text style={styles.menuButtonText}>
            🏠 Menú Principal
          </Text>
        </TouchableOpacity>
      </View>

      {/* Modal de Game Over */}
      {gameOver && (
        <View style={styles.gameOverContainer}>
          <View
            style={[
              styles.gameOverModal,
              {
                borderColor: isChristmas ? '#c41e3a' : '#ff4757',
              },
            ]}
          >
            <Text
              style={[
                styles.gameOverTitle,
                {
                  color: isChristmas ? '#c41e3a' : '#ff4757',
                },
              ]}
            >
              {isChristmas ? '🎅 ¡OH NO!' : 'GAME OVER'}
            </Text>

            <Text style={styles.gameOverScore}>
              Puntuación Final: {score}
            </Text>
            
            <Text style={styles.gameOverLength}>
              Longitud alcanzada: {snake.length}
            </Text>

            {score > highScore && (
              <Text style={styles.newRecord}>
                🎉 ¡NUEVO RÉCORD! 🎉
              </Text>
            )}

            <View style={styles.gameOverButtons}>
              <TouchableOpacity
                style={[
                  styles.gameOverButton,
                  {
                    backgroundColor: isChristmas ? '#c41e3a' : '#667eea',
                  },
                ]}
                onPress={resetGame}
              >
                <Text style={styles.gameOverButtonText}>
                  Reintentar 🔄 
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.gameOverButton,
                  styles.gameOverButtonSecondary,
                ]}
                onPress={() => {
                  setGameStarted(false);
                }}
              >
                <Text style={styles.gameOverButtonText}>
                  🏠 Menú
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      )}
    </SafeAreaView>
  );
}

// Estilos
const styles = StyleSheet.create({
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },

  // Estilos del menú 
  menuContainer: {
    backgroundColor: 'white',
    padding: 30,
    borderRadius: 20,
    width: '90%',
    maxWidth: 400,
    alignItems: 'center',
  },
  title: {
    fontSize: 42,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 10,
  },
  subtitle: {
    fontSize: 16,
    color: '#1c0c0cff',
    marginBottom: 10,
    textAlign: 'center',
  },
  instructionsButton: {
    backgroundColor: '#4a6fa5',
    paddingVertical: 12,
    paddingHorizontal: 25,
    borderRadius: 10,
    marginBottom: 20,
    width: '100%',
    alignItems: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.2,
    shadowRadius: 3,
    elevation: 4,
  },
  instructionsButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: 'white',
  },
  quickInfo: {
    backgroundColor: '#e8f4f8',
    padding: 10,
    borderRadius: 8,
    marginTop: 15,
    width: '100%',
    alignItems: 'center',
  },
  quickInfoText: {
    fontSize: 14,
    color: '#333',
    fontWeight: '600',
  },
  section: {
    width: '100%',
    marginBottom: 20,
  },
  modoclasico: {
    backgroundColor: '#87e4b5ff',
    padding: 15,
    borderRadius: 15,
  },
  sectionTitle: {
    fontSize: 20,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 15,
    textAlign: 'center',
  },
  buttonRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 10,
  },
  button: {
    flex: 1,
    padding: 15,
    borderRadius: 10,
    alignItems: 'center',
  },
  buttonEasy: {
    backgroundColor: '#84fab0',
  },
  buttonMedium: {
    backgroundColor: '#ffd89b',
  },
  buttonHard: {
    backgroundColor: '#813434ff',
  },
  buttonText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#ffffffff',
  },
  christmasSection: {
    backgroundColor: '#c41e3a',
    padding: 15,
    borderRadius: 15,
  },
  christmasTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: 'white',
    marginBottom: 15,
    textAlign: 'center',
  },
  buttonChristmas: {
    backgroundColor: 'white',
  },
  buttonChristmasText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#c41e3a',
  },
  highScoreContainer: {
    backgroundColor: '#fff3cd',
    padding: 15,
    borderRadius: 10,
    borderWidth: 2,
    borderColor: '#ffc107',
    marginTop: 10,
  },
  highScoreText: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#856404',
  },

  // Estilos del modal de instrucciones
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: 20,
  },
  modalContainer: {
    backgroundColor: 'white',
    borderRadius: 20,
    padding: 25,
    width: '90%',
    maxHeight: '80%',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 10,
    elevation: 10,
  },
  modalTitle: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
    marginBottom: 20,
  },
  instructionSection: {
    marginBottom: 20,
    backgroundColor: '#f8f9fa',
    padding: 15,
    borderRadius: 10,
  },
  sectionTitle: {
    fontSize: 18,
    fontWeight: 'bold',
    color: '#4a6fa5',
    marginBottom: 10,
  },
  instructionText: {
    fontSize: 14,
    color: '#555',
    lineHeight: 20,
  },
  fruitInfo: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 15,
    backgroundColor: 'white',
    padding: 10,
    borderRadius: 8,
  },
  fruitEmojiInfo: {
    fontSize: 28,
    marginRight: 15,
  },
  fruitDetails: {
    flex: 1,
  },
  fruitName: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#333',
    marginBottom: 3,
  },
  fruitDescription: {
    fontSize: 14,
    color: '#666',
    marginBottom: 3,
  },
  fruitNote: {
    fontSize: 12,
    color: '#888',
    fontStyle: 'italic',
  },
  modeInfo: {
    backgroundColor: 'white',
    padding: 12,
    borderRadius: 8,
    marginBottom: 10,
  },
  modeTitle: {
    fontSize: 16,
    fontWeight: 'bold',
    color: '#c41e3a',
    marginBottom: 5,
  },
  modeDescription: {
    fontSize: 14,
    color: '#666',
    lineHeight: 18,
  },
  difficultyRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 5,
  },
  difficultyBadge: {
    flex: 1,
    padding: 10,
    borderRadius: 8,
    alignItems: 'center',
  },
  difficultyText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#333',
    textAlign: 'center',
  },
  difficultySubtext: {
    fontSize: 10,
    color: '#666',
    textAlign: 'center',
    marginTop: 2,
  },
  closeButton: {
    backgroundColor: '#4a6fa5',
    paddingVertical: 15,
    borderRadius: 10,
    alignItems: 'center',
    marginTop: 10,
  },
  closeButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: 'white',
  },

  // Estilos del juego
  christmasHeader: {
    fontSize: 24,
    color: 'white',
    fontWeight: 'bold',
    marginBottom: 10,
  },
  statsContainer: {
    flexDirection: 'row',
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    padding: 15,
    borderRadius: 15,
    marginBottom: 10,
    gap: 15,
  },
  statBox: {
    alignItems: 'center',
    flex: 1,
  },
  statLabel: {
    fontSize: 12,
    color: '#666',
    marginBottom: 5,
  },
  statValue: {
    fontSize: 24,
    fontWeight: 'bold',
    color: '#333',
  },
  specialFoodIndicator: {
    backgroundColor: 'rgba(255, 215, 0, 0.9)',
    padding: 8,
    borderRadius: 10,
    marginBottom: 10,
  },
  specialFoodText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
  },
  gameBoard: { 
    width: GRID_SIZE * CELL_SIZE,
    height: GRID_SIZE * CELL_SIZE,
    borderWidth: 3,
    borderRadius: 8,
    position: 'relative',
  },
  snakeSegment: {
    position: 'absolute',
    width: CELL_SIZE,
    height: CELL_SIZE,
    borderRadius: 5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  snakeHead: {
    fontSize: 14, 
    fontWeight: 'bold',
  },
  food: {
    position: 'absolute',
    width: CELL_SIZE,
    height: CELL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
  },
  foodEmoji: {
    fontSize: 16,
  },
  specialFood: {
    position: 'absolute',
    width: CELL_SIZE,
    height: CELL_SIZE,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 2,
    borderRadius: 10,
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 0 },
    shadowOpacity: 0.8,
    shadowRadius: 5,
    elevation: 8,
  },
  specialFoodEmoji: {
    fontSize: 18,
  },
  specialFoodTimer: {
    position: 'absolute',
    bottom: -5,
    width: '80%',
    height: 3,
    backgroundColor: '#ccc',
    borderRadius: 2,
  },
  timerBar: {
    height: '100%',
    backgroundColor: '#ff0000',
    width: '50%',
  },
  fruitLegend: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 10,
    gap: 20,
  },
  fruitItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.8)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 10,
  },
  fruitEmoji: {
    fontSize: 16,
    marginRight: 5,
  },
  fruitText: {
    fontSize: 12,
    fontWeight: 'bold',
    color: '#333',
  },

  // Estilos de controles
  controlsContainer: {
    marginTop: 15,
    alignItems: 'center',
    paddingHorizontal: 20,
  },
  controlRow: {
    flexDirection: 'row',
    gap: 10,
    marginVertical: 5,
  },
  controlButton: {
    width: 70, 
    height: 70, 
    backgroundColor: 'rgba(255, 255, 255, 0.95)',
    borderRadius: 15,
    alignItems: 'center',
    justifyContent: 'center',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.2,
    shadowRadius: 5,
    elevation: 6,
  },
  controlText: {
    fontSize: 36, 
    fontWeight: 'bold',
    color: '#333',
  },
  controlSpacer: {
    width: 70,
  },
  bottomPanel: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    width: '90%',
    marginTop: 15,
  },
  menuButton: {
    backgroundColor: 'rgba(255, 255, 255, 0.9)',
    paddingHorizontal: 20,
    paddingVertical: 10,
    borderRadius: 10,
  },
  menuButtonText: {
    fontSize: 14,
    fontWeight: 'bold',
    color: '#333',
  },

  // Estilos de Game Over 
  gameOverContainer: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.8)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  gameOverModal: {
    backgroundColor: 'rgba(0, 0, 0, 0.95)',
    padding: 40,
    borderRadius: 20,
    borderWidth: 3,
    alignItems: 'center',
    width: '80%',
  },
  gameOverTitle: {
    fontSize: 42,
    fontWeight: 'bold',
    marginBottom: 20,
  },
  gameOverScore: {
    fontSize: 20,
    color: 'white',
    marginBottom: 10,
  },
  gameOverLength: {
    fontSize: 18,
    color: 'white',
    marginBottom: 10,
  },
  newRecord: {
    fontSize: 18,
    color: '#ffc107',
    marginBottom: 20,
  },
  gameOverButtons: {
    flexDirection: 'row',
    gap: 15,
  },
  gameOverButton: {
    paddingHorizontal: 25,
    paddingVertical: 15,
    borderRadius: 10,
  },
  gameOverButtonSecondary: {
    backgroundColor: 'rgba(255, 255, 255, 0.2)',
    borderWidth: 2,
    borderColor: 'white',
  }, 
  gameOverButtonText: {
    fontSize: 16,
    fontWeight: 'bold',
    color: 'white',
  },
});