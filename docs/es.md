# Toyota North America

Controle y supervise su Toyota desde Gladys Assistant con la cuenta de la
**aplicación Toyota** (antes Toyota Entune / Remote Connect).

> **Países disponibles:** solo Estados Unidos 🇺🇸 y Canadá 🇨🇦. Los
> vehículos Toyota vendidos en Europa, Asia u otros lugares usan otros
> servicios de Toyota y esta integración no los admite. Los vehículos
> **Lexus** no son compatibles.

Es una integración **en la nube**: Gladys se comunica con los servidores de
Toyota por internet, nunca directamente con el vehículo.

## Requisitos previos

- Una cuenta Toyota con su vehículo añadido en la aplicación Toyota.
- Un vehículo con servicios conectados (2018 o posterior en la mayoría de los
  casos; los vehículos Entune 2017–2019 también son compatibles).
- La suscripción **Remote Connect** para los cierres, el arranque remoto, las
  luces de emergencia y el estado de puertas, ventanillas, maletero y capó.
  Sin ella, solo obtiene el odómetro, el nivel de combustible, la autonomía y
  la presión de los neumáticos.
- Gladys Assistant 5.3.0 o posterior.

## Configuración

1. Abra la pestaña **Configuración** de la integración.
2. Introduzca el **correo** y la **contraseña** de su cuenta Toyota, elija sus
   **unidades** (millas/psi o km/kPa) y pulse **Guardar**.
3. Pulse **Inicio de sesión — paso 1: enviar un código**. Toyota le envía un
   código de verificación por correo o SMS, como al iniciar sesión en la
   aplicación Toyota.
4. Introduzca el código en **Inicio de sesión — paso 2: validar el código** y
   pulse el botón. El mensaje indica cuántos vehículos se encontraron.
5. Abra la pestaña **Descubrimiento** y añada sus vehículos.

La sesión se guarda en el almacenamiento de la integración: no es necesario
volver a iniciar sesión tras un reinicio. Si Toyota cierra la sesión
(contraseña cambiada, inactividad muy larga), la pantalla de configuración lo
indica: repita los pasos 3 y 4.

El **intervalo de actualización** (10 minutos por defecto, 5 minutos como
mínimo) fija la frecuencia de lectura de cada vehículo. Leer más a menudo no
hace que el vehículo informe más a menudo, y Toyota limita las cuentas que
consultan demasiado rápido.

## Funciones del dispositivo vehículo

| Función                                       | Requiere                |
| --------------------------------------------- | ----------------------- |
| Odómetro, combustible, autonomía, velocidad   | —                       |
| Presión de neumáticos (4 neumáticos)          | —                       |
| Cierre de puertas (controlable)               | Remote Connect          |
| Arranque remoto (controlable)                 | Remote Connect          |
| Luces de emergencia (controlables)            | Remote Connect          |
| Puertas abiertas, ventanillas, maletero, capó | Remote Connect          |
| Nivel de batería, autonomía eléctrica, carga  | Híbrido enchufable / VE |

Toyota no informa del estado de las luces de emergencia: su valor es la
última orden enviada desde Gladys. Tras una orden, el vehículo se vuelve a
leer unos 45 segundos después para confirmar su estado real.

## Acciones de la pantalla de configuración

- **Inicio de sesión — paso 1 / paso 2** — ver más arriba.
- **Actualizar los vehículos ahora** — pide a cada vehículo un estado nuevo,
  lo lee y actualiza la lista de vehículos.
- **Cerrar sesión** — elimina la sesión de Toyota de Gladys.

## Escenas

Disparadores (categoría **Integraciones** del editor de escenas):

- **Vehículo cerrado o abierto** — filtro por vehículo y nuevo estado.
  Variables: `{{triggerEvent.data.state}}` (`locked` / `unlocked`),
  `{{triggerEvent.data.vehicle}}`.
- **Motor arrancado o detenido a distancia**.
- **Carga iniciada o detenida** (híbridos enchufables y eléctricos), con
  `{{triggerEvent.data.battery_level}}`.
- **Combustible bajo** / **Batería baja** — el nivel bajó del umbral de la
  configuración (15 % por defecto), una vez por cruce.

Un cambio hecho desde el propio Gladys (cierre desde una escena, desde el
panel…) no activa estos disparadores: una escena no puede entrar en bucle.

Acciones:

- **Enviar una orden a un Toyota** — cerrar, abrir, arrancar o detener el
  motor, encender o apagar las luces de emergencia, o actualizar el estado. La
  salida `success` vale `false` para un vehículo sin Remote Connect.
- **Leer el estado de un Toyota** — pone el estado de los cierres, puertas,
  ventanillas, motor, combustible, batería, carga, autonomía, odómetro y la
  posición a disposición de las acciones siguientes (por ejemplo: «cada noche
  a las 22 h, si el coche está abierto, cerrarlo y enviarme un mensaje»).

## Panel

Añada el widget **Vehículo Toyota** y elija un vehículo en sus ajustes.
Muestra el nivel de combustible o de batería, la autonomía y el odómetro (en
directo), el estado de cierres, puertas, ventanillas, motor y carga, la hora
del último informe y botones para cerrar o abrir, arrancar o detener el motor
(con confirmación) y abrir la posición del vehículo en un mapa.

## Solución de problemas

- **«Toyota rechazó el correo, la contraseña o el código»** — compruebe sus
  credenciales en la aplicación Toyota, guárdelas de nuevo y repita los dos
  pasos de inicio de sesión. Un código solo es válido unos minutos.
- **No se encontró ningún vehículo** — el vehículo debe estar añadido a la
  cuenta en la aplicación Toyota. Los vehículos anteriores a 2017 no tienen
  servicios conectados.
- **Los cierres y las puertas nunca se actualizan** — se necesita la
  suscripción Remote Connect; la prueba incluida con el vehículo puede haber
  caducado.
- **Los valores son antiguos** — un vehículo aparcado solo informa al
  despertarse. Use **Actualizar los vehículos ahora** para pedirle un estado
  nuevo.
- Consulte los registros de la integración (Integraciones → Toyota North
  America → Registros). Las contraseñas, códigos y tokens nunca se escriben en
  los registros.
