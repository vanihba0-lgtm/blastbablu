package com.blastbablu.game.lan

import android.content.Context
import android.net.wifi.WifiManager
import org.json.JSONArray
import org.json.JSONObject
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.InetAddress
import java.net.SocketTimeoutException
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * BLAST BABLU! — Capacitor Android Native LAN Discovery Plugin (Scaffolding)
 *
 * STATUS: Source implemented for Capacitor Android integration.
 * NOT compiled locally because JDK (`java`/`javac`), `gradle`, and Android SDK
 * are not installed on this development machine.
 *
 * Required AndroidManifest.xml permissions (minimal set):
 * - android.permission.INTERNET
 * - android.permission.ACCESS_NETWORK_STATE
 * - android.permission.ACCESS_WIFI_STATE
 * - android.permission.CHANGE_WIFI_MULTICAST_STATE (for MulticastLock during UDP broadcast/mDNS)
 *
 * NOTE on mobile hotspot client isolation:
 * Some OEM Android hotspots block client-to-client broadcast packets.
 * The host phone itself is reachable on the hotspot gateway interface;
 * if broadcast is blocked, the app must report a clear connectivity message
 * instead of pretending a room is reachable.
 */
object BlastBabluLanProtocol {
    const val DISCOVERY_PORT = 47777
    const val GAME_PORT = 47778
    const val BEACON_MAGIC = "BB_LAN_V2"
}

class BlastBabluLanDiscovery(private val context: Context) {
    private val advertising = AtomicBoolean(false)
    private val executor = Executors.newCachedThreadPool()
    private var multicastLock: WifiManager.MulticastLock? = null

    private fun acquireMulticastLock() {
        val wifi = context.applicationContext.getSystemService(Context.WIFI_SERVICE) as? WifiManager
        if (wifi != null && multicastLock == null) {
            multicastLock = wifi.createMulticastLock("blast_bablu_lan").apply {
                setReferenceCounted(false)
                acquire()
            }
        }
    }

    private fun releaseMulticastLock() {
        try {
            multicastLock?.takeIf { it.isHeld }?.release()
        } catch (_: Exception) {
            // Ignore cleanup errors
        } finally {
            multicastLock = null
        }
    }

    fun startAdvertisingRoom(
        roomCode: String,
        hostNickname: String,
        port: Int,
        playerCount: Int,
        maxPlayers: Int,
    ) {
        stopAdvertisingRoom()
        advertising.set(true)
        acquireMulticastLock()

        executor.execute {
            var socket: DatagramSocket? = null
            try {
                socket = DatagramSocket().apply { broadcast = true }
                val broadcastAddr = InetAddress.getByName("255.255.255.255")
                while (advertising.get()) {
                    val beacon = JSONObject()
                        .put("magic", BlastBabluLanProtocol.BEACON_MAGIC)
                        .put("roomCode", roomCode)
                        .put("hostNickname", hostNickname)
                        .put("port", port)
                        .put("playerCount", playerCount)
                        .put("maxPlayers", maxPlayers)
                        .put("platform", "android")
                        .toString()
                        .toByteArray(Charsets.UTF_8)

                    val packet = DatagramPacket(
                        beacon,
                        beacon.size,
                        broadcastAddr,
                        BlastBabluLanProtocol.DISCOVERY_PORT,
                    )
                    socket.send(packet)
                    Thread.sleep(1500)
                }
            } catch (_: Exception) {
                // Swallow on socket stop / hotspot transition
            } finally {
                socket?.close()
                releaseMulticastLock()
            }
        }
    }

    fun stopAdvertisingRoom() {
        advertising.set(false)
        releaseMulticastLock()
    }

    fun discoverRooms(timeoutMs: Int = 2500): JSONArray {
        val results = mutableMapOf<String, JSONObject>()
        var socket: DatagramSocket? = null
        acquireMulticastLock()
        try {
            socket = DatagramSocket(BlastBabluLanProtocol.DISCOVERY_PORT).apply {
                reuseAddress = true
                soTimeout = 250
            }
            val deadline = System.currentTimeMillis() + timeoutMs.coerceIn(500, 5000)
            val buffer = ByteArray(2048)

            while (System.currentTimeMillis() < deadline) {
                val packet = DatagramPacket(buffer, buffer.size)
                try {
                    socket.receive(packet)
                    val text = String(packet.data, 0, packet.length, Charsets.UTF_8)
                    val json = JSONObject(text)
                    if (json.optString("magic") == BlastBabluLanProtocol.BEACON_MAGIC) {
                        val code = json.optString("roomCode")
                        if (code.isNotEmpty()) {
                            json.put("hostAddress", packet.address.hostAddress ?: "")
                            json.put("discoveredAtMs", System.currentTimeMillis())
                            results[code] = json
                        }
                    }
                } catch (_: SocketTimeoutException) {
                    // Continue polling until deadline
                }
            }
        } catch (_: Exception) {
            // Return whatever rooms were discovered before error
        } finally {
            socket?.close()
            releaseMulticastLock()
        }

        val array = JSONArray()
        results.values.forEach { array.put(it) }
        return array
    }
}
