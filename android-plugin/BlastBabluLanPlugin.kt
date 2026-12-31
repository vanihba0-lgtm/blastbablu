package com.blastbablu.game.lan

import android.content.Context
import android.net.wifi.WifiManager
import com.getcapacitor.JSArray
import com.getcapacitor.JSObject
import com.getcapacitor.Plugin
import com.getcapacitor.PluginCall
import com.getcapacitor.PluginMethod
import com.getcapacitor.annotation.CapacitorPlugin
import org.json.JSONObject
import java.io.DataInputStream
import java.io.DataOutputStream
import java.net.DatagramPacket
import java.net.DatagramSocket
import java.net.Inet4Address
import java.net.InetAddress
import java.net.NetworkInterface
import java.net.ServerSocket
import java.net.Socket
import java.net.SocketTimeoutException
import java.util.concurrent.CopyOnWriteArrayList
import java.util.concurrent.Executors
import java.util.concurrent.atomic.AtomicBoolean

/**
 * BLAST BABLU! — Capacitor Android Native LAN Plugin
 *
 * STATUS: Complete Kotlin source for Capacitor 6/7 Android integration.
 * NOT compiled locally because JDK (`java`/`javac`), `gradle`, and Android SDK
 * are not installed on this development machine.
 *
 * Minimal AndroidManifest.xml permissions required:
 * - android.permission.INTERNET
 * - android.permission.ACCESS_NETWORK_STATE
 * - android.permission.ACCESS_WIFI_STATE
 * - android.permission.CHANGE_WIFI_MULTICAST_STATE
 *
 * Registration in MainActivity.java/kt:
 *   registerPlugin(BlastBabluLanPlugin::class.java)
 *
 * Protocol:
 * - Discovery: UDP broadcast beacon on port 47777 (255.255.255.255:47777)
 * - Gameplay:  Length-prefixed UTF-8 JSON envelopes over TCP port 47778
 *
 * NOTE on hotspot client isolation:
 * Some OEM Android hotspots block client-to-client broadcast packets. When no
 * beacons can be received, the UI must honestly report that local LAN discovery
 * may be restricted by the Wi-Fi/hotspot network.
 */
object BlastBabluLanProtocol {
    const val DISCOVERY_PORT = 47777
    const val GAME_PORT = 47778
    const val BEACON_MAGIC = "BB_LAN_V2"
    const val MAX_FRAME_BYTES = 16 * 1024
}

@CapacitorPlugin(name = "BlastBabluLan")
class BlastBabluLanPlugin : Plugin() {
    private val advertising = AtomicBoolean(false)
    private val runningServer = AtomicBoolean(false)
    private val executor = Executors.newCachedThreadPool()
    private var multicastLock: WifiManager.MulticastLock? = null
    private var serverSocket: ServerSocket? = null
    private var clientSocket: Socket? = null
    private val connectedClients = CopyOnWriteArrayList<Socket>()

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

    private fun getLocalIpv4Addresses(): List<String> {
        val list = mutableListOf<String>()
        try {
            val interfaces = NetworkInterface.getNetworkInterfaces()
            while (interfaces.hasMoreElements()) {
                val iface = interfaces.nextElement()
                if (!iface.isUp || iface.isLoopback) continue
                val addrs = iface.inetAddresses
                while (addrs.hasMoreElements()) {
                    val addr = addrs.nextElement()
                    if (addr is Inet4Address && !addr.isLoopbackAddress) {
                        addr.hostAddress?.let { list.add(it) }
                    }
                }
            }
        } catch (_: Exception) {
            // Return whatever was detected
        }
        return list
    }

    private fun writeFrame(socket: Socket, data: String) {
        val bytes = data.toByteArray(Charsets.UTF_8)
        if (bytes.size > BlastBabluLanProtocol.MAX_FRAME_BYTES) return
        val out = DataOutputStream(socket.getOutputStream())
        synchronized(socket) {
            out.writeInt(bytes.size)
            out.write(bytes)
            out.flush()
        }
    }

    private fun listenOnSocket(socket: Socket, peerLabel: String) {
        executor.execute {
            try {
                val input = DataInputStream(socket.getInputStream())
                while (!socket.isClosed) {
                    val len = input.readInt()
                    if (len <= 0 || len > BlastBabluLanProtocol.MAX_FRAME_BYTES) break
                    val buf = ByteArray(len)
                    input.readFully(buf)
                    val payload = String(buf, Charsets.UTF_8)
                    val event = JSObject()
                    event.put("data", payload)
                    event.put("fromAddress", peerLabel)
                    notifyListeners("lanMessage", event)
                }
            } catch (_: Exception) {
                // Socket closed / disconnected
            } finally {
                connectedClients.remove(socket)
                try {
                    socket.close()
                } catch (_: Exception) {
                    // Ignore
                }
                val closeEvent = JSObject()
                closeEvent.put("fromAddress", peerLabel)
                notifyListeners("lanPeerClosed", closeEvent)
            }
        }
    }

    @PluginMethod
    fun getNetworkInfo(call: PluginCall) {
        val res = JSObject()
        val arr = JSArray()
        getLocalIpv4Addresses().forEach { arr.put(it) }
        res.put("ipv4Addresses", arr)
        call.resolve(res)
    }

    @PluginMethod
    fun startAdvertisingRoom(call: PluginCall) {
        val roomCode = call.getString("roomCode") ?: return call.reject("roomCode required")
        val hostNickname = call.getString("hostNickname") ?: "Host"
        val port = call.getInt("port", BlastBabluLanProtocol.GAME_PORT) ?: BlastBabluLanProtocol.GAME_PORT
        val playerCount = call.getInt("playerCount", 1) ?: 1
        val maxPlayers = call.getInt("maxPlayers", 10) ?: 10

        stopInternal()
        advertising.set(true)
        runningServer.set(true)
        acquireMulticastLock()

        // Start TCP host server for incoming client connections
        executor.execute {
            try {
                val ss = ServerSocket(port)
                serverSocket = ss
                while (runningServer.get() && !ss.isClosed) {
                    val client = ss.accept()
                    connectedClients.add(client)
                    listenOnSocket(client, client.inetAddress.hostAddress ?: "lan-peer")
                }
            } catch (_: Exception) {
                // Server stopped
            }
        }

        // Broadcast UDP discovery beacon every 1.5s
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

                    socket.send(
                        DatagramPacket(
                            beacon,
                            beacon.size,
                            broadcastAddr,
                            BlastBabluLanProtocol.DISCOVERY_PORT,
                        ),
                    )
                    Thread.sleep(1500)
                }
            } catch (_: Exception) {
                // Transition or stop
            } finally {
                socket?.close()
                releaseMulticastLock()
            }
        }

        call.resolve()
    }

    @PluginMethod
    fun stopAdvertisingRoom(call: PluginCall) {
        advertising.set(false)
        releaseMulticastLock()
        call.resolve()
    }

    @PluginMethod
    fun discoverRooms(call: PluginCall) {
        val timeoutMs = call.getInt("timeoutMs", 2500) ?: 2500
        executor.execute {
            val results = mutableMapOf<String, JSObject>()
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
                                val entry = JSObject()
                                entry.put("roomCode", code)
                                entry.put("hostNickname", json.optString("hostNickname", "Host"))
                                entry.put("hostAddress", packet.address.hostAddress ?: "")
                                entry.put("port", json.optInt("port", BlastBabluLanProtocol.GAME_PORT))
                                entry.put("playerCount", json.optInt("playerCount", 1))
                                entry.put("maxPlayers", json.optInt("maxPlayers", 10))
                                entry.put("platform", json.optString("platform", "android"))
                                entry.put("discoveredAtMs", System.currentTimeMillis())
                                results[code] = entry
                            }
                        }
                    } catch (_: SocketTimeoutException) {
                        // Keep listening until deadline
                    }
                }
            } catch (_: Exception) {
                // Return partial results honestly
            } finally {
                socket?.close()
                releaseMulticastLock()
            }

            val arr = JSArray()
            results.values.forEach { arr.put(it) }
            val res = JSObject()
            res.put("rooms", arr)
            call.resolve(res)
        }
    }

    @PluginMethod
    fun connectToRoom(call: PluginCall) {
        val hostAddress = call.getString("hostAddress") ?: return call.reject("hostAddress required")
        val port = call.getInt("port", BlastBabluLanProtocol.GAME_PORT) ?: BlastBabluLanProtocol.GAME_PORT
        executor.execute {
            try {
                clientSocket?.close()
                val sock = Socket(hostAddress, port)
                clientSocket = sock
                listenOnSocket(sock, hostAddress)
                call.resolve()
            } catch (e: Exception) {
                call.reject("Failed to connect to LAN host: ${e.message}")
            }
        }
    }

    @PluginMethod
    fun sendRaw(call: PluginCall) {
        val data = call.getString("data") ?: return call.resolve()
        executor.execute {
            clientSocket?.takeIf { !it.isClosed }?.let { sock ->
                try {
                    writeFrame(sock, data)
                } catch (_: Exception) {
                    // Ignore
                }
            }
            connectedClients.forEach { sock ->
                if (!sock.isClosed) {
                    try {
                        writeFrame(sock, data)
                    } catch (_: Exception) {
                        // Ignore
                    }
                }
            }
        }
        call.resolve()
    }

    @PluginMethod
    fun disconnect(call: PluginCall) {
        stopInternal()
        call.resolve()
    }

    private fun stopInternal() {
        advertising.set(false)
        runningServer.set(false)
        try {
            serverSocket?.close()
        } catch (_: Exception) {
            // Ignore
        }
        serverSocket = null
        try {
            clientSocket?.close()
        } catch (_: Exception) {
            // Ignore
        }
        clientSocket = null
        connectedClients.forEach { sock ->
            try {
                sock.close()
            } catch (_: Exception) {
                // Ignore
            }
        }
        connectedClients.clear()
        releaseMulticastLock()
    }

    override fun handleOnDestroy() {
        stopInternal()
        executor.shutdownNow()
        super.handleOnDestroy()
    }
}
